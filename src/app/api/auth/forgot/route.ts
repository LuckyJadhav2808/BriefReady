import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { parse, route, json, rateLimit, clientIp } from "@/lib/api";
import { createPasswordReset } from "@/lib/auth";

const schema = z.object({ email: z.string().email().max(200) });

/**
 * Always returns 202 so the endpoint cannot be used to enumerate accounts.
 * In development with EMAIL_DEV_MODE=true, the reset link is returned in the
 * response; never log secret reset tokens in production.
 */
export const POST = route(async (req) => {
  const body = parse(schema, await req.json());
  const email = body.email.trim().toLowerCase();
  rateLimit(`forgot:${clientIp(req)}:${email}`, 5, 300_000);

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (rows.length) {
    const token = await createPasswordReset(rows[0].id);
    const link = `${process.env.APP_ORIGIN ?? ""}/reset?token=${token}`;
    if (process.env.EMAIL_DEV_MODE === "true") {
      return json({ ok: true, devLink: link }, 202);
    }
    console.info(`[auth] password reset issued for user ${rows[0].id}`);
  }
  return json({ ok: true }, 202);
});
