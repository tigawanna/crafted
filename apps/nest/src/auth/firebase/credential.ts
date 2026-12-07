import { applicationDefault, cert, type Credential } from "firebase-admin/app";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Firebase Admin credential for this process.
 *
 * `applicationDefault()` signs custom tokens through the IAM Credentials API
 * (`signBlob`) even when GOOGLE_APPLICATION_CREDENTIALS names a service-account
 * key. Loading that key with `cert()` signs locally instead, so local dev with
 * a key file needs no IAM API or Token Creator grant. Cloud Run sets no key
 * file and keeps `applicationDefault()` (metadata server + `signBlob`).
 */
export function firebaseCredential({ keyFile }: { keyFile: string | undefined }): Credential {
  if (keyFile && isServiceAccountKey({ path: resolve(keyFile) })) {
    return cert(resolve(keyFile));
  }
  return applicationDefault();
}

/** `authorized_user` and external-account files stay on the ADC path. */
function isServiceAccountKey({ path }: { path: string }) {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    return (
      typeof parsed === "object" &&
      parsed !== null &&
      "type" in parsed &&
      parsed.type === "service_account"
    );
  } catch {
    return false;
  }
}
