import { route, json, rateLimit, clientIp } from "@/lib/api";
import { createSession } from "@/lib/auth";
import { ensureDemoSeeded } from "@/lib/demo";

export const POST = route(async (req) => {
  rateLimit(`demo:${clientIp(req)}`, 20, 60_000);
  const demoUser = await ensureDemoSeeded();
  await createSession(demoUser.id);
  return json({ ok: true, user: demoUser });
});
