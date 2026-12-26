/** Largest decompressed part accepted, so a crafted file cannot exhaust the browser's memory. */
const MAX_BYTES = 256 * 1024 * 1024;

/**
 * Native decompression. Reading must run while writing: awaiting the write first waits forever,
 * because the stream accepts input only once something reads its output.
 */
export async function inflate(data: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress files. Please use a current Chrome, Edge, Firefox or Safari.');
  }
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  const feed = writer.write(new Uint8Array(data)).then(() => writer.close());
  feed.catch(() => undefined); // surfaced by the reader below
  const reader = ds.readable.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      total += value.length;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error('This file expands to more than 256 MB and was not opened.');
      }
    }
  } catch (err) {
    // Padding after the compressed data is common in PDFs: keep what was decoded
    if (parts.length === 0 || total > MAX_BYTES) throw err;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
