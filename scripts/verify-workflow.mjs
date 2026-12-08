/**
 * Real-time end-to-end workflow verification & demo script.
 *
 * Tests the complete BriefReady pipeline against a running server:
 *   1. Demo authentication
 *   2. Project creation with realistic client brief
 *   3. AI analysis (requirements, span verification, open questions, deliverables, brief)
 *   4. Dependency graph generation + live blocker clearing on confirmation
 *   5. Baseline approval + ScopeGuard comparison, promotion, and idempotency
 *   6. Cleanup (pass --keep to retain the demo project)
 *
 * Usage:
 *   node scripts/verify-workflow.mjs
 *   BASE_URL=http://localhost:3000 node scripts/verify-workflow.mjs --keep
 */

const BASE = process.env.BASE_URL || "http://localhost:3000";
const KEEP = process.argv.includes("--keep");

const SAMPLE_BRIEF = [
  "Hi team — we need a customer portal and Stripe checkout flow built in Next.js for our B2B wholesale store.",
  "Customers must be able to sign in with email and password, view past invoices, and download PDF receipts.",
  "Admins need a role-based dashboard to approve new wholesale accounts and export monthly CSV reports.",
  "Please make the design feel clean, modern, and fast, and maybe add Slack alerts later if time permits.",
  "We are aiming to launch before Q3, though exact hosting and SLA details are still to be decided.",
].join(" ");

const FOLLOW_UP_MESSAGE =
  "Quick update: can we also add Apple Pay, monthly subscription billing, and a mobile app for drivers? Also keep the PDF receipts.";

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function req(cookie, path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, ok: res.ok, json, headers: res.headers };
}

async function main() {
  console.log(`\n=== BriefReady Real-Time Workflow Test (${BASE}) ===\n`);

  // 1. Authenticate via demo endpoint
  const auth = await req(null, "/api/auth/demo", { method: "POST", body: "{}" });
  assert(auth.ok, `Demo auth failed with HTTP ${auth.status}`);
  const setCookie = auth.headers.get("set-cookie");
  assert(setCookie, "No session cookie returned from /api/auth/demo");
  const cookie = setCookie.split(";")[0];
  console.log("1. Authenticated demo session.");

  let projectId = null;
  try {
    // 2. Create project
    const created = await req(cookie, "/api/projects", {
      method: "POST",
      body: JSON.stringify({
        name: "B2B Wholesale Portal (Live Verification)",
        client: "Acme Wholesale",
        request: SAMPLE_BRIEF,
      }),
    });
    assert(created.status === 201 && created.json?.project?.id, "Project creation failed");
    projectId = created.json.project.id;
    console.log(`2. Created project ${projectId}`);

    // 3. Run AI analysis
    const t0 = Date.now();
    const analysis = await req(cookie, `/api/projects/${projectId}/analyze`, {
      method: "POST",
      body: "{}",
    });
    const elapsed = Date.now() - t0;
    assert(
      analysis.ok,
      `AI analysis failed (HTTP ${analysis.status}): ${JSON.stringify(analysis.json)}`,
    );
    console.log(
      `3. AI analysis completed in ${elapsed}ms via ${analysis.json?.provider ?? "unknown"}/${analysis.json?.model ?? "unknown"}`,
    );

    // 4. Inspect full project payload
    const full = await req(cookie, `/api/projects/${projectId}`);
    assert(full.ok, `GET /api/projects/${projectId} failed`);
    const { sources, requirements, questions, deliverables, brief } = full.json;

    assert(sources?.length >= 1, "Expected at least 1 source request");
    assert(requirements?.length >= 3, `Expected >= 3 requirements, got ${requirements?.length}`);
    assert(questions?.length >= 1, `Expected >= 1 open question, got ${questions?.length}`);
    assert(deliverables?.length >= 1, `Expected >= 1 deliverable, got ${deliverables?.length}`);
    assert(brief && Array.isArray(brief.sections) && brief.sections.length >= 1, "Expected brief sections");

    const sourceText = sources[0].content;
    let verifiedSpans = 0;
    let failedSpans = 0;
    for (const r of requirements) {
      if (r.sourceSpan) {
        if (
          r.sourceStart != null &&
          r.sourceEnd != null &&
          sourceText.slice(r.sourceStart, r.sourceEnd) === r.sourceSpan
        ) {
          verifiedSpans++;
        } else {
          failedSpans++;
        }
      }
    }
    assert(
      failedSpans === 0,
      `Found ${failedSpans} requirements with mismatched sourceSpan offsets`,
    );

    const reqCounts = {
      confirmed: requirements.filter((r) => r.classification === "confirmed").length,
      unclear: requirements.filter((r) => r.classification === "unclear").length,
      missing: requirements.filter((r) => r.classification === "missing").length,
    };
    console.log(
      `4. Extracted: ${requirements.length} requirements (${reqCounts.confirmed} confirmed, ${reqCounts.unclear} unclear, ${reqCounts.missing} missing; ${verifiedSpans} verbatim spans verified), ${questions.length} questions, ${deliverables.length} deliverables, ${brief.sections.length} brief sections.`,
    );

    // 5. Inspect dependency graph & clear a blocker
    const graphBefore = await req(cookie, `/api/projects/${projectId}/graph`);
    assert(graphBefore.ok, "GET /graph failed");
    const nodesBefore = graphBefore.json.nodes.length;
    console.log(
      `5. Dependency graph: ${nodesBefore} nodes, ${graphBefore.json.edges.length} edges, ${graphBefore.json.totalUnresolved} unresolved.`,
    );

    const linkedQ = questions.find((q) => q.requirementId);
    if (linkedQ) {
      const ans = await req(cookie, `/api/projects/${projectId}/questions/${linkedQ.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "answered",
          answer: "Confirmed in client call: Q3 launch on Vercel with 99.9% SLA.",
          answeredOrigin: "client",
        }),
      });
      assert(ans.ok, "Failed to answer linked question");

      const conf = await req(
        cookie,
        `/api/projects/${projectId}/requirements/${linkedQ.requirementId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ classification: "confirmed" }),
        },
      );
      assert(conf.ok, "Failed to confirm linked requirement");

      const graphAfter = await req(cookie, `/api/projects/${projectId}/graph`);
      assert(graphAfter.ok, "GET /graph after confirmation failed");
      assert(
        graphAfter.json.nodes.length < nodesBefore || nodesBefore === 0,
        "Expected confirmed blocker node to be removed from graph",
      );
      console.log(
        `   Answered question & confirmed linked requirement → graph nodes dropped ${nodesBefore} -> ${graphAfter.json.nodes.length}.`,
      );
    }

    // 6. Approve Baseline v1
    const base = await req(cookie, `/api/projects/${projectId}/baseline`, {
      method: "POST",
      body: JSON.stringify({ note: "Live workflow verification baseline", acknowledge: true }),
    });
    assert(base.ok, `Baseline approval failed (HTTP ${base.status})`);
    console.log(`6. Baseline v${base.json?.baseline?.version ?? 1} approved.`);

    // 7. Run ScopeGuard comparison + triage + promote + idempotency check
    const sg = await req(cookie, `/api/projects/${projectId}/scopeguard`, {
      method: "POST",
      body: JSON.stringify({ content: FOLLOW_UP_MESSAGE }),
    });
    assert(sg.status === 201 && sg.json?.items?.length >= 1, "ScopeGuard comparison failed");
    const targetItem = sg.json.items[0];
    console.log(
      `7. ScopeGuard classified ${sg.json.items.length} statement(s) via ${sg.json.provider}/${sg.json.model}.`,
    );

    const accept = await req(cookie, `/api/projects/${projectId}/scopeguard/${targetItem.id}`, {
      method: "PATCH",
      body: JSON.stringify({ state: "accepted" }),
    });
    assert(accept.ok, "ScopeGuard PATCH accept failed");

    const promote1 = await req(
      cookie,
      `/api/projects/${projectId}/scopeguard/${targetItem.id}`,
      { method: "POST", body: "{}" },
    );
    assert(promote1.status === 201, `ScopeGuard promote failed (HTTP ${promote1.status})`);

    const promote2 = await req(
      cookie,
      `/api/projects/${projectId}/scopeguard/${targetItem.id}`,
      { method: "POST", body: "{}" },
    );
    assert(
      promote2.status === 409,
      `Expected HTTP 409 on duplicate promote, got ${promote2.status}`,
    );
    console.log("   Promoted accepted scope item & verified 409 duplicate-promote guard.");
  } finally {
    if (projectId && !KEEP) {
      const del = await req(cookie, `/api/projects/${projectId}`, { method: "DELETE" });
      if (del.ok) {
        console.log(`8. Cleaned up temporary project ${projectId}.`);
      }
    } else if (projectId && KEEP) {
      console.log(`8. Retained demo project at ${BASE}/app/projects/${projectId}`);
    }
  }

  console.log("\nALL REAL-TIME WORKFLOW CHECKS PASSED.\n");
}

main().catch((err) => {
  console.error("\nWORKFLOW TEST FAILED:", err);
  process.exit(1);
});
