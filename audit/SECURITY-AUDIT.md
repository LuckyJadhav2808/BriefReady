# BriefReady — Security Audit

**Classification:** `CRITICAL` | `HIGH` | `MEDIUM` | `LOW` | `INFORMATIONAL`  
*(No destructive exploitation was performed; findings are from static code inspection.)*

---

## 1. Findings Summary

### HIGH
1. **Open Redirect on Sign-In (`src/app/(auth)/signin/page.tsx:13,26`)**
   - `const next = params.get("next") || "/app";` followed by `router.push(next);` without validating that `next` is a safe internal path (starting with `/` and not `//`). Attackers can craft phishing links like `/signin?next=https://evil.com`.

### MEDIUM
2. **Active Sessions Not Revoked on Password Reset (`src/app/api/auth/reset/route.ts`)**
   - Resetting a password updates `users.passwordHash` but leaves all existing rows in `sessions` valid for up to 30 days.
3. **Plaintext Password Reset Tokens Logged (`src/app/api/auth/forgot/route.ts:25`)**
   - `console.info(\`[auth] password reset requested for ${email}: ${link}\`)` writes single-use reset tokens to server logs in production.
4. **Rate Limiting Bypassable & Unbounded Memory (`src/lib/api.ts:79-91`, `signup/route.ts`, `signin/route.ts`, `forgot/route.ts`)**
   - `signup`, `signin`, and `forgot` rate-limit by `email` rather than client IP, allowing unlimited credential stuffing / account-creation spam across different emails.
   - The in-memory `Map` never evicts expired entries (DoS/memory growth) and does not persist across serverless instances.
5. **Cross-Project `requirementId` Reference (`questions/route.ts`, `deliverables/route.ts`)**
   - `POST` and `PATCH` accept any `requirementId` UUID without checking that the requirement belongs to the current `projectId` (and thus the current user). `GET /questions` and `GET /deliverables` `leftJoin(requirements)` would return the foreign requirement's `title`/`description`.
6. **Non-Atomic Password Reset Consumption (`src/lib/auth.ts:90-111`)**
   - `consumePasswordReset()` sets `usedAt` before `users` is updated; no transaction wraps both operations.

### LOW
7. **No CSRF Origin Check on State-Changing Routes**
   - Relies solely on `SameSite=Lax` cookies (`br_session`), which protects against most cross-site POSTs, but explicit `Origin`/`Referer` verification or CSRF tokens are absent.
8. **No Security Headers Configured (`next.config.ts`)**
   - `next.config.ts` is empty (`{}`). No `Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`, or `X-Content-Type-Options` headers are configured.
9. **Inline `dangerouslySetInnerHTML` in `src/app/layout.tsx:41`**
   - Static `themeScript` string only (no user input), so not exploitable, but requires `'unsafe-inline'` or a hash if CSP is added later.
10. **Popup HTML Escaping Incomplete (`src/app/app/projects/[id]/questions/page.tsx:142`)**
    - `w.document.write(...)` escapes `<` (`body.replace(/</g, "&lt;")`) but not `&` or `>`, and does not set `noopener` on `window.open("", "_blank")`.

### INFORMATIONAL
11. **No Row Level Security (RLS) in PostgreSQL:** Isolation is enforced in application queries (`projects.userId`).
12. **Password Hashing:** Salted `scryptSync` (64-byte key, 16-byte random salt, `timingSafeEqual`) is solid.
13. **SQL Injection:** Drizzle parameterized queries are used throughout; no raw string interpolation in SQL.
14. **Secrets Exposure:** No `.env` committed; `.env.example` has placeholders only; AI keys are server-side only.
15. **Dependency Vulnerabilities:** **NOT VERIFIED** (`node_modules/` and `package-lock.json` absent; `npm audit` cannot be run).
