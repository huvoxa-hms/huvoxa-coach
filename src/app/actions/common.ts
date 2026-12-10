import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { getStorage } from "@/lib/pipeline/byo-storage";
import { getTranscriptionProvider } from "@/lib/pipeline/transcription";
import type { PipelineDeps } from "@/lib/pipeline/process";

export const db = () => getDb();
export const pipelineDeps = (): PipelineDeps => ({ db: getDb(), cipher: getCipher(), storage: getStorage(getDb(), getCipher()), transcriber: getTranscriptionProvider() });

/** Server actions report problems by returning to the page with a message, not by crashing. */
export function fail(path: string, err: unknown): never {
  const message = err instanceof Error ? err.message : "Something went wrong";
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
