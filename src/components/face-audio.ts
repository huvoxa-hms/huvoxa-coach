/** Small helpers that turn a browser audio analyser into numbers the face can use. */
export function levelOf(an: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  an.getByteTimeDomainData(buf);
  let s = 0;
  for (let i = 0; i < buf.length; i++) { const v = (buf[i]! - 128) / 128; s += v * v; }
  return Math.sqrt(s / buf.length);
}

/**
 * Four bands of the speaking voice: low (chest), low-mid (body of the voice), high-mid (clarity), high (breath and s sounds).
 * Assumes fftSize 1024 at 48 kHz (about 47 Hz per bin). Values are roughly 0 to 1.
 */
export function bandsOf(an: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number[] {
  an.getByteFrequencyData(buf);
  const ranges: [number, number][] = [[2, 8], [8, 26], [26, 64], [64, 128]];
  return ranges.map(([a, b]) => { let s = 0; for (let i = a; i < b; i++) s += buf[i]!; return Math.min(1, (s / (b - a) / 255) * 1.6); });
}
