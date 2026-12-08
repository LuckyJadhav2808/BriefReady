import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { parse, route, json, ApiError, rateLimit, clientIp } from "@/lib/api";
import { createSession, hashPassword } from "@/lib/auth";

const schema = z.object({
  email: z.string().email().max(200),
  name: z.string().max(120).default(""),
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .max(200),
});

export const POST = route(async (req) => {
  const body = parse(schema, await req.json());
  rateLimit(`signup:${clientIp(req)}`, 10, 300_000);

  const email = body.email.trim().toLowerCase();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing.length) {
    throw new ApiError(409, "An account already exists for that email.");
  }

  const displayName = body.name.trim() || email.split("@")[0];
  const [user] = await db
    .insert(users)
    .values({
      email,
      name: displayName,
      passwordHash: hashPassword(body.password),
    })
    .returning({ id: users.id, name: users.name });

  await createSession(user.id);
  return json({ ok: true, user: { id: user.id, email, name: user.name } }, 201);
});

export const GET = route(async () => {
  throw new ApiError(405, "Method not allowed.");
});
