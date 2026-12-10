import crypto from "node:crypto";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateDeviceCode(): string {
  const bytes = crypto.randomBytes(4);
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `MARA-${suffix}`;
}

export function generateDeviceSecret(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateCliToken(): string {
  return `mw_${crypto.randomBytes(32).toString("base64url")}`;
}
