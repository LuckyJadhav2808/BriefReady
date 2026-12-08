import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { route, json } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";

export const GET = route(async () => {
  const user = await getCurrentUser();
  if (!user) return json({ user: null });
  const projects = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  return json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      verified: projects.length > 0,
    },
  });
});
