import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { eq, and, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions, passwordResets } from "@/db/schema";
import type { User } from "@/db/schema";

const COOKIE = "br_session";
const SESSION_DAYS = 30;
const RESET_MINUTES = 30;

/* ---------------- password hashing ---------------- */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = stored.split("$");
    if (scheme !== "scrypt" || !salt || !hash) return false;
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/* ---------------- sessions ---------------- */

export async function createSession(userId: string): Promise<string> {
  const id = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ id, userId, expiresAt });
  const store = await cookies();
  store.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return id;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const id = store.get(COOKIE)?.value;
  if (id) {
    await db.delete(sessions).where(eq(sessions.id, id));
  }
  store.delete(COOKIE);
}

/** Resolves the signed-in user or null. Deduplicated per RSC request via React.cache(). */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const store = await cookies();
    const id = store.get(COOKIE)?.value;
    if (!id) return null;
    const rows = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
      .limit(1);
    return rows[0]?.user ?? null;
  } catch {
    return null;
  }
});

/* ---------------- password reset ---------------- */

export async function createPasswordReset(userId: string): Promise<string> {
  const id = randomBytes(24).toString("hex");
  await db.insert(passwordResets).values({
    id,
    userId,
    expiresAt: new Date(Date.now() + RESET_MINUTES * 60e3),
  });
  return id;
}

export async function resetPasswordWithToken(
  token: string,
  newPasswordHash: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.id, token),
          gt(passwordResets.expiresAt, new Date()),
          sql`${passwordResets.usedAt} is null`,
        ),
      )
      .limit(1);
    const row = rows[0];
    if (!row) return false;

    await tx
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(eq(passwordResets.id, token));

    await tx
      .update(users)
      .set({ passwordHash: newPasswordHash })
      .where(eq(users.id, row.userId));

    // Revoke all active sessions so stolen sessions cannot persist after reset.
    await tx.delete(sessions).where(eq(sessions.userId, row.userId));
    return true;
  });
}

export const SESSION_COOKIE = COOKIE;
