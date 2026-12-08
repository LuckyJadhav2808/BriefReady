import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { parse, route, json, requireUser } from "@/lib/api";

const schema = z.object({ name: z.string().min(1).max(120) });

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const body = parse(schema, await req.json());
  const [updated] = await db
    .update(users)
    .set({ name: body.name.trim() })
    .where(eq(users.id, user.id))
    .returning({ id: users.id, email: users.email, name: users.name });
  return json({ user: updated });
});
