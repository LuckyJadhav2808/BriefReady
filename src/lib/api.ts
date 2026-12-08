import "server-only";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getCurrentUser } from "@/lib/auth";
import type { User } from "@/db/schema";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}

export function json<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export function fail(status: number, message: string, detail?: unknown) {
  return NextResponse.json({ error: message, detail }, { status });
}

/** Throws 401 unless a valid session exists. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "You need to sign in to do that.");
  return user;
}

/** Parses a body with a Zod schema, converting failures to a 400. */
export function parse<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(
      400,
      "Some fields need attention.",
      result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    );
  }
  return result.data;
}

/** Wraps a route handler with consistent error handling. */
export function route(
  handler: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>,
) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return fail(err.status, err.message, err.detail);
      }
      console.error("[api]", err);
      return fail(500, "Something went wrong on our side. Nothing was changed.");
    }
  };
}

/** Asserts the project belongs to the user. Returns nothing; throws 404. */
export async function assertProjectOwnership(
  projectId: string,
  userId: string,
): Promise<void> {
  assertUuid(projectId, "project");
  const { db } = await import("@/db");
  const { projects } = await import("@/db/schema");
  const { eq, and } = await import("drizzle-orm");
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  if (!rows.length) throw new ApiError(404, "That project does not exist.");
}

/** Ensures a linked requirement belongs to the given project. */
export async function assertRequirementInProject(
  projectId: string,
  requirementId: string | null | undefined,
): Promise<void> {
  if (!requirementId) return;
  assertUuid(requirementId, "requirement");
  const { db } = await import("@/db");
  const { requirements } = await import("@/db/schema");
  const { eq, and } = await import("drizzle-orm");
  const rows = await db
    .select({ id: requirements.id })
    .from(requirements)
    .where(
      and(eq(requirements.id, requirementId), eq(requirements.projectId, projectId)),
    )
    .limit(1);
  if (!rows.length) {
    throw new ApiError(400, "The linked requirement does not belong to this project.");
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns true if the string is a valid UUID. */
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Validates a route UUID parameter, throwing 404 when malformed. */
export function assertUuid(value: string, label = "resource"): string {
  if (!UUID_RE.test(value)) {
    throw new ApiError(404, `That ${label} does not exist.`);
  }
  return value;
}

/** Extracts a best-effort client IP for rate limiting. */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Basic in-memory rate limiter for expensive operations, with bounded eviction. */
const buckets = new Map<string, { n: number; t: number }>();
export function rateLimit(key: string, max = 20, windowMs = 60_000): void {
  const now = Date.now();
  if (buckets.size > 2000) {
    for (const [k, v] of buckets) {
      if (now - v.t > windowMs) buckets.delete(k);
    }
  }
  const b = buckets.get(key);
  if (!b || now - b.t > windowMs) {
    buckets.set(key, { n: 1, t: now });
    return;
  }
  b.n += 1;
  if (b.n > max) {
    throw new ApiError(429, "Too many requests. Please wait a moment.");
  }
}
