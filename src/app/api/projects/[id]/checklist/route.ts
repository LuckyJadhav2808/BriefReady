import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, clientChecklistItems, requirements } from "@/db/schema";
import { assertProjectOwnership, json, parse, requireUser, route } from "@/lib/api";

const CATEGORIES = ["asset", "access", "content", "decision"] as const;

const createSchema = z.union([
  z.object({
    action: z.literal("suggest"),
  }),
  z.object({
    label: z.string().trim().min(2, "Give the checklist item a label.").max(160),
    description: z.string().trim().max(500).default(""),
    category: z.enum(CATEGORIES).default("asset"),
  }),
]);

const DEFAULT_HOMEWORK = [
  {
    label: "Brand guidelines & logo files",
    description: "SVG/PNG logos, color codes, and typography preferences.",
    category: "asset" as const,
  },
  {
    label: "Copy, imagery & core content",
    description: "Final headlines, product/service copy, and approved photos.",
    category: "content" as const,
  },
  {
    label: "Hosting, domain & third-party access",
    description: "Registrar, staging server, or API/payment dashboard credentials.",
    category: "access" as const,
  },
];

export const GET = route(async (_req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);

  const items = await db
    .select()
    .from(clientChecklistItems)
    .where(eq(clientChecklistItems.projectId, id))
    .orderBy(clientChecklistItems.position, clientChecklistItems.createdAt);

  return json({ items });
});

export const POST = route(async (req, ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await assertProjectOwnership(id, user.id);
  const body = parse(createSchema, await req.json());

  const posRows = await db
    .select({
      n: sql<number>`coalesce(max(${clientChecklistItems.position}), -1) + 1`,
    })
    .from(clientChecklistItems)
    .where(eq(clientChecklistItems.projectId, id));
  let nextPos = posRows[0]?.n ?? 0;

  if ("action" in body && body.action === "suggest") {
    const [existing, reqs] = await Promise.all([
      db
        .select({ label: clientChecklistItems.label })
        .from(clientChecklistItems)
        .where(eq(clientChecklistItems.projectId, id)),
      db
        .select({
          title: requirements.title,
          description: requirements.description,
          category: requirements.category,
          classification: requirements.classification,
        })
        .from(requirements)
        .where(eq(requirements.projectId, id)),
    ]);

    const seen = new Set(existing.map((e) => e.label.toLowerCase()));
    const candidates: {
      label: string;
      description: string;
      category: (typeof CATEGORIES)[number];
    }[] = [];

    for (const r of reqs) {
      if (r.category === "responsibility" || r.classification === "missing") {
        const lower = `${r.title} ${r.description}`.toLowerCase();
        if (
          /brand|logo|figma|design|asset|copy|content|access|credential|hosting|domain|api|key|account|menu|photo/.test(
            lower,
          )
        ) {
          const cat: (typeof CATEGORIES)[number] = /access|credential|hosting|domain|api|key|account/.test(
            lower,
          )
            ? "access"
            : /copy|content|menu|photo/.test(lower)
              ? "content"
              : "asset";
          candidates.push({
            label: r.title.slice(0, 160),
            description: r.description.slice(0, 500),
            category: cat,
          });
        }
      }
    }

    for (const def of DEFAULT_HOMEWORK) {
      if (candidates.length >= 6) break;
      candidates.push(def);
    }

    const toInsert = candidates.filter((c) => {
      const k = c.label.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    if (!toInsert.length) {
      return json({ items: [], createdCount: 0 });
    }

    const created = await db
      .insert(clientChecklistItems)
      .values(
        toInsert.map((c) => ({
          projectId: id,
          label: c.label,
          description: c.description,
          category: c.category,
          position: nextPos++,
        })),
      )
      .returning();

    await db.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "checklist.suggested",
      detail: { count: created.length },
    });

    return json({ items: created, createdCount: created.length }, 201);
  }

  if ("label" in body) {
    const [created] = await db
      .insert(clientChecklistItems)
      .values({
        projectId: id,
        label: body.label,
        description: body.description,
        category: body.category,
        position: nextPos,
      })
      .returning();

    await db.insert(activityLogs).values({
      projectId: id,
      userId: user.id,
      action: "checklist.created",
      detail: { id: created.id, label: created.label },
    });

    return json({ item: created }, 201);
  }

  return json({ error: "Invalid request." }, 400);
});
