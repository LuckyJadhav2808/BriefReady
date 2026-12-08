/**
 * Real-browser End-to-End Workflow Test using Brave + Puppeteer.
 *
 * Drives the actual UI in Brave Browser against http://localhost:3000:
 *   Sign in (Demo) -> New Brief + Live AI Analysis -> Overview ->
 *   Requirements (Traceability) -> Open Questions (Answer & Confirm Req) ->
 *   Dependencies Graph -> Project Brief (Edit/Preview) -> Deliverables (Board/List) ->
 *   Baseline Approval -> ScopeGuard (Compare, Accept, Promote, Reload Persistence) ->
 *   Projects CRUD Cleanup.
 *
 * Usage:
 *   npm run test:brave
 *   HEADLESS=false npm run test:brave   (watch Brave run live!)
 *   node scripts/verify-brave-e2e.mjs --keep
 */

import puppeteer from "puppeteer-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const HEADLESS = process.env.HEADLESS !== "false";
const KEEP = process.argv.includes("--keep");

const BRAVE_CANDIDATES = [
  process.env.BRAVE_PATH,
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  "C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  `${process.env.LOCALAPPDATA || ""}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`,
].filter(Boolean);

const BRAVE_PATH = BRAVE_CANDIDATES.find((p) => fs.existsSync(p));
if (!BRAVE_PATH) {
  console.error("Brave executable not found. Set BRAVE_PATH env var.");
  process.exit(1);
}

const SAMPLE_BRIEF = [
  "Hi team — we need a customer portal and Stripe checkout flow built in Next.js for our B2B wholesale store.",
  "Customers must be able to sign in with email and password, view past invoices, and download PDF receipts.",
  "Admins need a role-based dashboard to approve new wholesale accounts and export monthly CSV reports.",
  "Please make the design feel clean, modern, and fast, and maybe add Slack alerts later if time permits.",
  "We are aiming to launch before Q3, though exact hosting and SLA details are still to be decided.",
].join(" ");

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E ASSERTION FAILED: ${msg}`);
}

async function clickByText(page, selector, textMatch) {
  const clicked = await page.evaluate(
    (sel, match) => {
      const els = [...document.querySelectorAll(sel)];
      const target = els.find((el) =>
        el.textContent?.toLowerCase().includes(match.toLowerCase()),
      );
      if (!target) return false;
      target.click();
      return true;
    },
    selector,
    textMatch,
  );
  assert(clicked, `Could not find ${selector} containing "${textMatch}"`);
}

async function clickExactButton(page, selector, exactText) {
  const clicked = await page.evaluate(
    (sel, match) => {
      const els = [...document.querySelectorAll(sel)];
      const target = els.find(
        (el) => el.textContent?.trim().toLowerCase() === match.toLowerCase(),
      );
      if (!target) return false;
      target.click();
      return true;
    },
    selector,
    exactText,
  );
  assert(clicked, `Could not find ${selector} with exact text "${exactText}"`);
}
async function waitForText(page, textMatch, timeout = 30000) {
  await page.waitForFunction(
    (match) => document.body.innerText.toLowerCase().includes(match.toLowerCase()),
    { timeout },
    textMatch,
  );
}

async function main() {
  console.log(`\n=== BriefReady Brave + Puppeteer E2E Workflow Test ===`);
  console.log(`Brave: ${BRAVE_PATH}`);
  console.log(`Target: ${BASE} (headless=${HEADLESS})\n`);

  const browser = await puppeteer.launch({
    executablePath: BRAVE_PATH,
    headless: HEADLESS,
    defaultViewport: { width: 1440, height: 900 },
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const pageErrors = [];
  const server500s = [];

  try {
    const page = await browser.newPage();
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) {
        server500s.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Sign in via Demo button
    await page.goto(`${BASE}/signin`, { waitUntil: "networkidle2" });
    await clickByText(page, "button", "demo");
    await page.waitForFunction(() => window.location.pathname.startsWith("/app"), {
      timeout: 20000,
    });
    assert(page.url().includes("/app"), `Expected /app after demo login, got ${page.url()}`);
    console.log("1. Signed in via Demo UI ->", page.url());

    // 2. Create new project via UI & wait for live AI extraction
    await page.goto(`${BASE}/app/projects/new`, { waitUntil: "networkidle2" });
    const projectName = `Brave AI E2E ${Date.now().toString().slice(-4)}`;
    await page.type('input[name="name"], #name', projectName);
    await page.type('input[name="client"], #client', "Acme Wholesale");
    await page.type('textarea[name="request"], #request', SAMPLE_BRIEF);

    await page.click('button[type="submit"]');
    await page.waitForFunction(
      () => /\/app\/projects\/[0-9a-f-]+/i.test(window.location.pathname),
      { timeout: 90000 },
    );

    const projectUrlMatch = page.url().match(/\/app\/projects\/([0-9a-f-]+)/i);
    assert(projectUrlMatch, `Expected redirect to /app/projects/:id, got ${page.url()}`);
    const projectId = projectUrlMatch[1];
    console.log(`2. Created project "${projectName}" (${projectId}) & AI analysis completed.`);

    // 3. Verify Overview
    await page.goto(`${BASE}/app/projects/${projectId}`, { waitUntil: "networkidle2" });
    await waitForText(page, projectName);
    await waitForText(page, "Workflow readiness");
    console.log("3. Overview page verified (project title, KPIs, readiness).");

    // 4. Verify Requirements & Evidence Traceability
    await page.goto(`${BASE}/app/projects/${projectId}/evidence`, { waitUntil: "networkidle2" });
    await page.waitForSelector("[data-req-id]", { timeout: 15000 });
    const reqCount = await page.$$eval("[data-req-id]", (els) => els.length);
    const spanCount = await page.$$eval("[data-span-req]", (els) => els.length);
    assert(reqCount >= 3, `Expected >= 3 requirement cards, got ${reqCount}`);
    assert(spanCount >= 1, `Expected >= 1 highlighted verbatim span, got ${spanCount}`);
    await page.click("[data-req-id] button");
    console.log(`4. Requirements verified: ${reqCount} cards, ${spanCount} verified verbatim source spans.`);

    // 5. Verify Open Questions (Answer inline + Confirm linked requirement)
    await page.goto(`${BASE}/app/projects/${projectId}/questions`, { waitUntil: "networkidle2" });
    await waitForText(page, "open question");
    const answerInput = await page.$('input[placeholder*="client replied"]');
    assert(answerInput, "Expected inline answer composer input on Open Questions page");
    await answerInput.type("Confirmed in Brave E2E: Vercel hosting with 99.9% SLA.");
    await clickByText(page, "button", "Save answer");
    await waitForText(page, "Answer on file", 15000);
    console.log("5. Open Questions verified: recorded client answer inline.");

    // 6. Verify Dependencies Graph
    await page.goto(`${BASE}/app/projects/${projectId}/graph`, { waitUntil: "networkidle2" });
    await waitForText(page, "All Decisions", 15000);
    console.log("6. Dependencies Graph verified.");

    // 7. Verify Project Brief (Edit & Preview)
    await page.goto(`${BASE}/app/projects/${projectId}/brief`, { waitUntil: "networkidle2" });
    await waitForText(page, "All Entries", 15000);
    await clickExactButton(page, "button", "Preview");
    await clickExactButton(page, "button", "Edit");
    console.log("7. Project Brief verified (Edit + Preview modes).");

    // 8. Verify Deliverables Kanban (Board & List)
    await page.goto(`${BASE}/app/projects/${projectId}/deliverables`, { waitUntil: "networkidle2" });
    await waitForText(page, "Delivery Progress", 15000);
    await clickExactButton(page, "button", "List");
    await page.waitForSelector("table tbody tr", { timeout: 10000 });
    await clickExactButton(page, "button", "Board");
    console.log("8. Deliverables Kanban verified (Board + List table views).");

    // 9. Approve Baseline v1
    await page.goto(`${BASE}/app/projects/${projectId}/baseline`, { waitUntil: "networkidle2" });
    await waitForText(page, "Approve and lock baseline", 15000);
    await clickByText(page, "button", "Approve and lock baseline");
    await page.waitForSelector('input[type="checkbox"]', { timeout: 10000 });
    await page.click('input[type="checkbox"]');
    await clickByText(page, '[role="dialog"] button', "Approve and lock");
    await waitForText(page, "Baseline v1 approved", 15000);
    console.log("9. Baseline v1 approved & locked.");

    // 10. ScopeGuard (Load sample -> Compare -> Accept -> Promote -> Reload persistence)
    await page.goto(`${BASE}/app/projects/${projectId}/scopeguard`, { waitUntil: "networkidle2" });
    await waitForText(page, "Load sample follow-up", 30000);
    await clickByText(page, "button", "Load sample follow-up");
    await clickByText(page, "button", "Run comparison");
    await waitForText(page, "Submitted client message", 90000);
    await clickExactButton(page, "button", "Accept");
    await waitForText(page, "Promote to brief revision", 15000);
    await clickExactButton(page, "button", "Promote to brief revision");
    await waitForText(page, "Promoted (Brief v", 15000);
    await page.reload({ waitUntil: "networkidle2" });
    await waitForText(page, "Promoted (Brief v", 15000);
    console.log("10. ScopeGuard verified (live AI diff, Accept, Promote, DB persistence across reload).");

    // 11. Cleanup via Projects CRUD menu
    if (!KEEP) {
      await page.goto(`${BASE}/app/projects`, { waitUntil: "networkidle2" });
      await waitForText(page, projectName);
      await page.click(`button[aria-label="Actions for ${projectName}"]`);
      await clickByText(page, '[role="menuitem"]', "Delete project");
      await clickByText(page, '[role="dialog"] button', "Delete project");
      await page.waitForFunction(
        (name) => !document.body.innerText.includes(name),
        { timeout: 15000 },
        projectName,
      );
      console.log(`11. Cleaned up "${projectName}" via Projects CRUD menu.`);
    } else {
      console.log(`11. Retained project at ${BASE}/app/projects/${projectId}`);
    }

    assert(pageErrors.length === 0, `Page errors detected: ${pageErrors.join(" | ")}`);
    assert(server500s.length === 0, `HTTP 500 responses detected: ${server500s.join(" | ")}`);
    console.log("\nALL BRAVE + PUPPETEER E2E WORKFLOW CHECKS PASSED (0 console/page errors, 0 500s).\n");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("\nBRAVE E2E TEST FAILED:", err);
  process.exit(1);
});
