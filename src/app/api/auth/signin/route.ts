import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { parse, route, json, ApiError, rateLimit, clientIp } from "@/lib/api";
import { createSession, verifyPassword } from "@/lib/auth";

const schema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

export const POST = route(async (req) => {
  const body = parse(schema, await req.json());
  const email = body.email.trim().toLowerCase();
  rateLimit(`signin:${clientIp(req)}:${email}`, 12, 300_000);

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user || !verifyPassword(body.password, user.passwordHash)) {
    throw new ApiError(401, "That email and password combination did not match.");
  }

  await createSession(user.id);
  return json({
    ok: true,
    user: { id: user.id, email: user.email, name: user.name },
  });
});
