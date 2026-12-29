import "server-only";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

const COOKIE = "session";
const MAX_AGE = 30 * 24 * 60 * 60;

/** PIN_HASH is base64, because .env files treat the "$" in a bcrypt hash as a variable. */
function config() {
  const { PIN_HASH, SESSION_SECRET } = process.env;
  if (!PIN_HASH || !SESSION_SECRET) return null;
  return {
    pinHash: Buffer.from(PIN_HASH, "base64").toString("utf8"),
    // Includes the PIN hash, so changing the PIN signs every device out.
    key: createHash("sha256").update(`${SESSION_SECRET}:${PIN_HASH}`).digest(),
  };
}

export const isPinConfigured = () => config() !== null;

export async function verifyPin(pin: string) {
  const settings = config();
  return settings !== null && bcrypt.compare(pin, settings.pinHash);
}

export async function createSession() {
  const settings = config();
  if (!settings) throw new Error("PIN_HASH and SESSION_SECRET must be set");
  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(settings.key);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    // Off outside Vercel, so a phone can sign in over http on the home network.
    secure: Boolean(process.env.VERCEL),
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export async function deleteSession() {
  (await cookies()).delete(COOKIE);
}

export async function hasSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  const settings = config();
  if (!token || !settings) return false;
  try {
    await jwtVerify(token, settings.key, { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}
