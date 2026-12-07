import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** RFC 7636 S256: base64url(SHA-256(verifier)), no padding. */
export function s256Challenge({ verifier }: { verifier: string }) {
  return createHash("sha256").update(verifier, "ascii").digest("base64url");
}

export function verifyPkce({ verifier, challenge }: { verifier: string; challenge: string }) {
  const expected = Buffer.from(challenge, "ascii");
  const actual = Buffer.from(s256Challenge({ verifier }), "ascii");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** 256-bit single-use handoff code, URL-safe. */
export function newHandoffCode() {
  return randomBytes(32).toString("base64url");
}

/** Codes are stored hashed so a database read cannot be replayed as a sign-in. */
export function hashHandoffCode({ code }: { code: string }) {
  return createHash("sha256").update(code, "ascii").digest("hex");
}
