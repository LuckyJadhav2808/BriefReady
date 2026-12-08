import { z } from "zod";
import { parse, route, json, ApiError, rateLimit, clientIp } from "@/lib/api";
import { hashPassword, resetPasswordWithToken } from "@/lib/auth";

const schema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(10, "Use at least 10 characters.").max(200),
});

export const POST = route(async (req) => {
  const body = parse(schema, await req.json());
  rateLimit(`reset:${clientIp(req)}`, 15, 300_000);

  const ok = await resetPasswordWithToken(body.token, hashPassword(body.password));
  if (!ok) {
    throw new ApiError(400, "That reset link is invalid or has expired.");
  }
  return json({ ok: true });
});
