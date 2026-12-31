import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { invalid } from "./errors";

const ROOT = process.env.STORAGE_DIR ?? "storage"; // relative to the app's folder
const remote = () => (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY, bucket: process.env.SUPABASE_BUCKET ?? "hotel" } : null);

/** The file's own first bytes decide what it is. The name and the browser's claim are ignored. */
export function sniff(b: Buffer): { mime: string; ext: string; kind: "image" | "video" | "document" } | null {
  const h = b.subarray(0, 12);
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return { mime: "image/jpeg", ext: "jpg", kind: "image" };
  if (h.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png", kind: "image" };
  if (h.toString("latin1", 0, 4) === "RIFF" && h.toString("latin1", 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp", kind: "image" };
  if (h.toString("latin1", 4, 8) === "ftyp") return /avif|avis/.test(h.toString("latin1", 8, 12)) ? { mime: "image/avif", ext: "avif", kind: "image" } : { mime: "video/mp4", ext: "mp4", kind: "video" };
  if (h.toString("latin1", 0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf", kind: "document" };
  return null;
}
export async function store(buf: Buffer) {
  const t = sniff(buf);
  if (!t) throw invalid("Upload a JPG, PNG, WebP, AVIF, MP4 or PDF file.");
  if (buf.length > (t.kind === "video" ? 60 : 12) * 1024 * 1024) throw invalid(`That file is too large. The limit is ${t.kind === "video" ? 60 : 12} MB.`);
  const name = `${randomUUID()}.${t.ext}`, r = remote();
  if (r) {
    const res = await fetch(`${r.url}/storage/v1/object/${r.bucket}/${name}`, { method: "POST", headers: { authorization: `Bearer ${r.key}`, apikey: r.key, "content-type": t.mime }, body: new Uint8Array(buf) });
    if (!res.ok) throw new Error(`Storage refused the upload (${res.status})`);
  } else { await mkdir(/*turbopackIgnore: true*/ ROOT, { recursive: true }); await writeFile(path.join(/*turbopackIgnore: true*/ ROOT, name), buf); }
  return { path: `/media/${name}`, ...t, bytes: buf.length };
}
export async function read(name: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|avif|mp4|pdf)$/.test(name)) return null; // also rules out path traversal
  const mime = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", mp4: "video/mp4", pdf: "application/pdf" }[name.split(".")[1]]!;
  const r = remote();
  if (r) { const res = await fetch(`${r.url}/storage/v1/object/${r.bucket}/${name}`, { headers: { authorization: `Bearer ${r.key}`, apikey: r.key } }); return res.ok ? { data: Buffer.from(await res.arrayBuffer()), mime } : null; }
  return readFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ ROOT, name)).then((data) => ({ data, mime })).catch(() => null);
}
