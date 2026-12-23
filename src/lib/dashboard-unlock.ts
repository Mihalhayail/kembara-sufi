import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const dashboardUnlockCookieName = "kembara-sufi-dashboard-unlock";
const unlockDurationMs = 30 * 60 * 1000;

function signingKey() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is required to sign dashboard unlocks.");
  return key;
}

function signature(payload: string) {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export async function unlockDashboardForUser(userId: string) {
  const expiresAt = Date.now() + unlockDurationMs;
  const payload = `${userId}.${expiresAt}.${randomBytes(16).toString("hex")}`;
  const store = await cookies();
  store.set(dashboardUnlockCookieName, `${payload}.${signature(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
  });
  return expiresAt;
}

export async function isDashboardUnlockedForUser(userId: string) {
  const value = (await cookies()).get(dashboardUnlockCookieName)?.value;
  if (!value) return false;
  const [tokenUserId, expiry, nonce, suppliedSignature, ...extra] = value.split(".");
  if (extra.length || !tokenUserId || !expiry || !nonce || !suppliedSignature || tokenUserId !== userId) return false;
  const expiresAt = Number(expiry);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + unlockDurationMs) return false;
  const expected = Buffer.from(signature(`${tokenUserId}.${expiry}.${nonce}`), "base64url");
  const supplied = Buffer.from(suppliedSignature, "base64url");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export async function clearDashboardUnlock() {
  const store = await cookies();
  store.set(dashboardUnlockCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: 0,
  });
}
