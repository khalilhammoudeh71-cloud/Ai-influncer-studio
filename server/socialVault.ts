import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
function key() {
  return Buffer.from(process.env.YOUTUBE_TOKEN_KEY!, "base64");
}
export function seal(input: string, owner: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner));
  return Buffer.concat([
    iv,
    cipher.update(input),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function open(input: string, owner: string) {
  const b = Buffer.from(input, "base64"),
    cipher = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  cipher.setAAD(Buffer.from(owner));
  cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([
    cipher.update(b.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
