import "server-only";
import { randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  users,
  projects,
  sourceRequests,
  analysisRuns,
  requirements,
  decisionNodes,
  decisionEdges,
  clarificationQuestions,
  deliverables,
  acceptanceCriteria,
  projectBriefs,
  baselineVersions,
  scopeRequests,
  scopeItems,
  clientChecklistItems,
  activityLogs,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { locateSpan } from "@/lib/ai/extract";
import { buildGraph } from "@/lib/graph";
import { sectionsFromAnalysis } from "@/lib/brief";

export const DEMO_EMAIL = "demo@briefready.app";
export const DEMO_PASSWORD = "Demo@BriefReady2026";
export const DEMO_NAME = "Aarav Sharma (Demo)";

const DEMO_SOURCE = `Hi — we've got a storefront we need to get live soon. It should feel modern and really intuitive on mobile. Can you add a checkout with card payments? Also make it fast — nothing worse than a slow shop. We'd want it live by end of month probably.

Design files are with our marketing person, she can send them over. Budget is roughly what we discussed. Something like the site we saw last week, but better.`;

const DEMO_SCOPE_MSG = `Hi — quick follow up. Can we also add Apple Pay and a monthly subscription option, plus customer accounts with order history? And make the whole thing feel a bit more premium.`;

function spanFor(needle: string) {
  const hit = locateSpan(DEMO_SOURCE, needle);
  return hit
    ? { sourceSpan: hit.span, sourceStart: hit.start, sourceEnd: hit.end }
    : { sourceSpan: null, sourceStart: null, sourceEnd: null };
}

/**
 * Ensures the demo account and its pre-seeded showcase project exist.
 * Idempotent: if the demo user already has a project, returns immediately.
 */
export async function ensureDemoSeeded(): Promise<{
  id: string;
  email: string;
  name: string;
}> {
  let [demoUser] = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.email, DEMO_EMAIL))
    .limit(1);

  if (!demoUser) {
    [demoUser] = await db
      .insert(users)
      .values({
        email: DEMO_EMAIL,
        name: DEMO_NAME,
        passwordHash: hashPassword(DEMO_PASSWORD),
      })
      .returning({ id: users.id, email: users.email, name: users.name });
  } else if (demoUser.name !== DEMO_NAME) {
    [demoUser] = await db
      .update(users)
      .set({ name: DEMO_NAME })
      .where(eq(users.id, demoUser.id))
      .returning({ id: users.id, email: users.email, name: users.name });
  }

  const existingProjects = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.userId, demoUser.id))
    .limit(1);

  if (existingProjects.length > 0) {
    return demoUser;
  }

  await db.transaction(async (tx) => {
    const [project] = await tx
      .insert(projects)
      .values({
        userId: demoUser.id,
        name: "Acme Storefront Rebuild",
        client: "Acme Co.",
        status: "approved",
        shareToken: randomBytes(24).toString("base64url"),
        shareEnabled: true,
      })
      .returning();

    const [source] = await tx
      .insert(sourceRequests)
      .values({
        projectId: project.id,
        content: DEMO_SOURCE,
        label: "Original client request",
      })
      .returning();

    const reqSeeds = [
      {
        title: "Checkout with card payments",
        description: "Feature requested: Can you add a checkout with card payments?",
        classification: "confirmed",
        category: "feature",
        origin: "client",
        reviewState: "reviewed",
        priority: "high",
        ...spanFor("Can you add a checkout with card payments?"),
      },
      {
        title: "Design files supplied by marketing",
        description:
          "Responsibility: Design files are with our marketing person, she can send them over.",
        classification: "confirmed",
        category: "responsibility",
        origin: "client",
        reviewState: "reviewed",
        priority: "medium",
        ...spanFor(
          "Design files are with our marketing person, she can send them over.",
        ),
      },
      {
        title: "Storefront launch timing",
        description:
          "Timing stated: we've got a storefront we need to get live soon / by end of month probably.",
        classification: "unclear",
        category: "deadline",
        origin: "ai",
        reviewState: "unreviewed",
        priority: "critical",
        ...spanFor("we've got a storefront we need to get live soon."),
      },
      {
        title: "Mobile responsiveness & modern UX",
        description:
          "Platform: It should feel modern and really intuitive on mobile.",
        classification: "unclear",
        category: "platform",
        origin: "ai",
        reviewState: "unreviewed",
        priority: "high",
        ...spanFor("It should feel modern and really intuitive on mobile."),
      },
      {
        title: "Performance expectation",
        description: "Quality expectation: Also make it fast — nothing worse than a slow shop.",
        classification: "unclear",
        category: "non_functional",
        origin: "ai",
        reviewState: "unreviewed",
        priority: "high",
        ...spanFor("Also make it fast — nothing worse than a slow shop."),
      },
      {
        title: "Commercial budget envelope",
        description: "Commercial statement: Budget is roughly what we discussed.",
        classification: "unclear",
        category: "budget",
        origin: "ai",
        reviewState: "unreviewed",
        priority: "critical",
        ...spanFor("Budget is roughly what we discussed."),
      },
      {
        title: "Payment provider selection undefined",
        description:
          "No payment gateway (Stripe, Adyen, etc.) or currency/tax rules were specified.",
        classification: "missing",
        category: "technical",
        origin: "ai",
        reviewState: "unreviewed",
        priority: "critical",
        sourceSpan: null,
        sourceStart: null,
        sourceEnd: null,
      },
      {
        title: "Acceptance criteria undefined",
        description:
          "No testable conditions were stated for considering the work complete.",
        classification: "missing",
        category: "non_functional",
        origin: "ai",
        reviewState: "unreviewed",
        priority: "high",
        sourceSpan: null,
        sourceStart: null,
        sourceEnd: null,
      },
    ];

    const insertedReqs = await tx
      .insert(requirements)
      .values(
        reqSeeds.map((r, i) => ({
          projectId: project.id,
          sourceId: source.id,
          ...r,
          position: i,
        })),
      )
      .returning();

    const graph = buildGraph(insertedReqs);
    const nodeIds = graph.nodes.length
      ? (
          await tx
            .insert(decisionNodes)
            .values(graph.nodes.map((n) => ({ projectId: project.id, ...n })))
            .returning({ id: decisionNodes.id })
        ).map((r) => r.id)
      : [];

    const edgeValues = graph.edges
      .filter((e) => nodeIds[e.fromIndex] && nodeIds[e.toIndex])
      .map((e) => ({
        projectId: project.id,
        fromId: nodeIds[e.fromIndex],
        toId: nodeIds[e.toIndex],
        rationale: e.rationale,
        origin: e.origin,
      }));
    if (edgeValues.length) {
      await tx.insert(decisionEdges).values(edgeValues);
    }

    const insertedQs = await tx
      .insert(clarificationQuestions)
      .values([
        {
          projectId: project.id,
          requirementId: insertedReqs[6].id,
          question: "Which payment provider and currencies must the checkout support?",
          explanation:
            "Payment provider choice determines SDK integration, tax handling, and sandbox testing.",
          context: insertedReqs[6].description,
          priority: "critical",
          status: "answered",
          answer: "Stripe Checkout (USD & EUR) with standard card payments.",
          answeredOrigin: "client",
          position: 0,
        },
        {
          projectId: project.id,
          requirementId: insertedReqs[2].id,
          question:
            "The request says “live soon” and “end of month probably”. What is the firm target launch date?",
          explanation: "A hedged date cannot be scheduled against.",
          context: insertedReqs[2].description,
          priority: "critical",
          status: "open",
          position: 1,
        },
        {
          projectId: project.id,
          requirementId: insertedReqs[5].id,
          question:
            "What commercial envelope and milestone billing schedule should we work within?",
          explanation: "“Roughly what we discussed” is not recorded in writing.",
          context: insertedReqs[5].description,
          priority: "high",
          status: "open",
          position: 2,
        },
        {
          projectId: project.id,
          requirementId: insertedReqs[4].id,
          question:
            "What measurable speed target applies to “make it fast” (e.g. LCP under 2.5s on mobile)?",
          explanation: "Without a threshold, performance cannot be verified at handover.",
          context: insertedReqs[4].description,
          priority: "high",
          status: "open",
          position: 3,
        },
      ])
      .returning();

    const [delCheckout] = await tx
      .insert(deliverables)
      .values([
        {
          projectId: project.id,
          requirementId: insertedReqs[0].id,
          title: "Card payment checkout flow",
          description: "End-to-end checkout supporting card payments via Stripe.",
          priority: "critical",
          status: "in_progress",
          notes: "Client confirmed Stripe USD/EUR during kickoff.",
          position: 0,
        },
        {
          projectId: project.id,
          requirementId: insertedReqs[3].id,
          title: "Responsive mobile storefront UI",
          description: "Storefront templates built from marketing's Figma files.",
          priority: "high",
          status: "not_started",
          notes: "Waiting on final Figma handoff from marketing.",
          position: 1,
        },
      ])
      .returning();

    const insertedCriteria = await tx
      .insert(acceptanceCriteria)
      .values([
        {
          deliverableId: delCheckout.id,
          text: "Test card payment succeeds end-to-end and generates an order confirmation.",
          origin: "confirmed",
          done: true,
          position: 0,
        },
        {
          deliverableId: delCheckout.id,
          text: "Declined card displays a clear, recoverable error without losing cart state.",
          origin: "suggested",
          done: false,
          position: 1,
        },
      ])
      .returning();

    const sections = sectionsFromAnalysis(insertedReqs, insertedQs);
    const [brief] = await tx
      .insert(projectBriefs)
      .values({
        projectId: project.id,
        version: 1,
        title: "Acme Storefront Rebuild — Project Brief",
        sections,
      })
      .returning();

    const snapshot = {
      brief,
      requirements: insertedReqs,
      deliverables: [delCheckout],
      criteria: insertedCriteria,
      openQuestions: insertedQs.filter((q) => q.status === "open"),
      source,
      projectName: project.name,
      client: project.client,
    };

    const [baseline] = await tx
      .insert(baselineVersions)
      .values({
        projectId: project.id,
        version: 1,
        title: "Acme Storefront Rebuild — baseline v1",
        snapshot,
        note: "Initial approved scope after kickoff call.",
        approvedBy: demoUser.id,
      })
      .returning();

    const [scopeReq] = await tx
      .insert(scopeRequests)
      .values({
        projectId: project.id,
        baselineId: baseline.id,
        content: DEMO_SCOPE_MSG,
        status: "compared",
        provider: "briefready-rule-engine/1.0",
      })
      .returning();

    await tx.insert(scopeItems).values([
      {
        requestId: scopeReq.id,
        projectId: project.id,
        classification: "modified",
        requirementId: insertedReqs[0].id,
        deliverableId: delCheckout.id,
        originalText:
          "Checkout with card payments — Feature requested: Can you add a checkout with card payments?",
        newText: "Can we also add Apple Pay and a monthly subscription option",
        explanation:
          "Extends the approved card-only checkout requirement with Apple Pay and recurring billing.",
        impact:
          "Linked deliverable “Card payment checkout flow”; 2 acceptance criteria reference this requirement; the approved baseline text would need a new revision.",
        evidence: "Baseline requirement: “Can you add a checkout with card payments?”",
        confidence: "high",
        state: "pending",
        position: 0,
      },
      {
        requestId: scopeReq.id,
        projectId: project.id,
        classification: "new",
        requirementId: null,
        deliverableId: null,
        originalText: "",
        newText: "plus customer accounts with order history?",
        explanation:
          "Nothing in the approved baseline covers user authentication or order history.",
        impact: "No approved deliverable currently accounts for this work.",
        evidence: "No baseline requirement shares enough language with this statement.",
        confidence: "high",
        state: "pending",
        position: 1,
      },
      {
        requestId: scopeReq.id,
        projectId: project.id,
        classification: "unclear",
        requirementId: null,
        deliverableId: null,
        originalText: "",
        newText: "And make the whole thing feel a bit more premium.",
        explanation:
          "Subjective aesthetic request — too vague to classify or estimate without examples.",
        impact: "No deliverable linkage could be established from the baseline.",
        evidence: "No baseline requirement shares enough language with this statement.",
        confidence: "low",
        state: "clarify",
        position: 2,
      },
    ]);

    await tx.insert(clientChecklistItems).values([
      {
        projectId: project.id,
        label: "Brand guidelines & Figma design files",
        description: "Logo SVGs, typography, and approved storefront mockups.",
        category: "asset",
        status: "submitted",
        clientValue: "https://figma.com/file/acme-storefront-v1",
        submittedAt: new Date(),
        position: 0,
      },
      {
        projectId: project.id,
        label: "Stripe / card payment merchant credentials",
        description: "Test & live publishable keys for checkout integration.",
        category: "access",
        status: "pending",
        position: 1,
      },
      {
        projectId: project.id,
        label: "Final product catalog copy & pricing",
        description: "Approved product descriptions and SKU list.",
        category: "content",
        status: "pending",
        position: 2,
      },
    ]);

    await tx.insert(analysisRuns).values({
      projectId: project.id,
      sourceId: source.id,
      provider: "briefready-rule-engine",
      model: "1.0",
      status: "completed",
      durationMs: 42,
      counts: { confirmed: 2, unclear: 4, missing: 2 },
    });

    await tx.insert(activityLogs).values([
      {
        projectId: project.id,
        userId: demoUser.id,
        action: "analysis.completed",
        detail: { counts: { confirmed: 2, unclear: 4, missing: 2 } },
      },
      {
        projectId: project.id,
        userId: demoUser.id,
        action: "baseline.approved",
        detail: { version: 1 },
      },
      {
        projectId: project.id,
        userId: demoUser.id,
        action: "scopeguard.compared",
        detail: { items: 3 },
      },
    ]);
  });

  return demoUser;
}
