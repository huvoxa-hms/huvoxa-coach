import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Temporary audio storage (Cloudflare R2). Audio sits here only until it has been transcribed, then it is deleted
 * (spec s17). Nothing else is ever stored in this bucket.
 */
export interface AudioStorage {
  presignUpload(key: string, contentType: string, expiresSec?: number): Promise<string>;
  presignDownload(key: string, expiresSec?: number): Promise<string>;
  /** Server-side upload for short clips (a coachee's voice note). Deleted straight after transcription. */
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Where this coach's audio goes: a key prefix that routes to their own bucket, or "" for the platform bucket. */
  prefixFor?(coachId: string): Promise<string>;
}

export class R2Storage implements AudioStorage {
  private s3: S3Client;
  constructor(private bucket: string, accountId: string, accessKeyId: string, secretAccessKey: string, custom?: { endpoint: string; region: string }) {
    this.s3 = new S3Client({
      region: custom?.region ?? "auto",
      endpoint: custom?.endpoint ?? `https://${accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: !!custom,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  static fromEnv(): R2Storage {
    const e = process.env;
    if (!e.R2_ACCOUNT_ID || !e.R2_ACCESS_KEY_ID || !e.R2_SECRET_ACCESS_KEY || !e.R2_BUCKET) throw new Error("R2 is not configured");
    return new R2Storage(e.R2_BUCKET, e.R2_ACCOUNT_ID, e.R2_ACCESS_KEY_ID, e.R2_SECRET_ACCESS_KEY);
  }
  presignUpload(key: string, contentType: string, expiresSec = 900) {
    return getSignedUrl(this.s3, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }), { expiresIn: expiresSec });
  }
  presignDownload(key: string, expiresSec = 300) {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: expiresSec });
  }
  async put(key: string, bytes: Uint8Array, contentType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: bytes, ContentType: contentType }));
  }
  async delete(key: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async exists(key: string) {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }
}

/** In-memory storage for tests and local development. */
export class MemoryStorage implements AudioStorage {
  readonly objects = new Set<string>();
  async presignUpload(key: string) {
    this.objects.add(key);
    return `memory://upload/${key}`;
  }
  async presignDownload(key: string) {
    return `memory://download/${key}`;
  }
  async put(key: string) {
    this.objects.add(key);
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
  async exists(key: string) {
    return this.objects.has(key);
  }
}
