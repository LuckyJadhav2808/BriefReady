import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  integer,
  boolean,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

const ts = () =>
  timestamp("created_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull();

/* ---------------------------------------------------------------
   Accounts
   --------------------------------------------------------------- */
export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull().default(""),
    passwordHash: text("password_hash").notNull(),
    createdAt: ts(),
  },
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: ts(),
  },
  (t) => [
    index("sessions_user_idx").on(t.userId),
    index("sessions_expires_idx").on(t.expiresAt),
  ],
);

export const passwordResets = pgTable(
  "password_resets",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: ts(),
  },
  (t) => [index("password_resets_user_idx").on(t.userId)],
);

/* ---------------------------------------------------------------
   Projects + immutable source material
   --------------------------------------------------------------- */
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    client: text("client").notNull().default(""),
    status: text("status").notNull().default("draft"), // draft | in_review | approved
    shareToken: text("share_token"),
    shareEnabled: boolean("share_enabled").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: ts(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (t) => [
    index("projects_user_idx").on(t.userId),
    index("projects_share_token_idx").on(t.shareToken),
  ],
);

/** The original client request. Append-only: never edited after creation. */
export const sourceRequests = pgTable(
  "source_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    label: text("label").notNull().default("Original client request"),
    sourceType: text("source_type").notNull().default("message"), // message | transcript
    createdAt: ts(),
  },
  (t) => [index("source_project_idx").on(t.projectId)],
);

export const analysisRuns = pgTable(
  "analysis_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => sourceRequests.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull(),
    model: text("model").notNull().default(""),
    status: text("status").notNull().default("completed"),
    durationMs: integer("duration_ms").notNull().default(0),
    counts: jsonb("counts").notNull().default({}),
    createdAt: ts(),
  },
  (t) => [index("analysis_project_idx").on(t.projectId)],
);

/* ---------------------------------------------------------------
   Requirements + evidence
   --------------------------------------------------------------- */
export const requirements = pgTable(
  "requirements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => sourceRequests.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    // confirmed | unclear | missing
    classification: text("classification").notNull().default("unclear"),
    category: text("category").notNull().default("general"),
    // Exact span quoted from the source. null for MISSING (nothing to quote).
    sourceSpan: text("source_span"),
    sourceStart: integer("source_start"),
    sourceEnd: integer("source_end"),
    // client | ai | user  — provenance, never disguised
    origin: text("origin").notNull().default("ai"),
    reviewState: text("review_state").notNull().default("unreviewed"), // unreviewed | reviewed
    priority: text("priority").notNull().default("medium"), // critical | high | medium | low
    position: integer("position").notNull().default(0),
    createdAt: ts(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (t) => [
    index("req_project_idx").on(t.projectId),
    index("req_class_idx").on(t.projectId, t.classification),
  ],
);

/* ---------------------------------------------------------------
   Decision Impact Graph
   --------------------------------------------------------------- */
export const decisionNodes = pgTable(
  "decision_nodes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id").references(() => requirements.id, {
      onDelete: "set null",
    }),
    label: text("label").notNull(),
    detail: text("detail").notNull().default(""),
    kind: text("kind").notNull().default("decision"), // decision | impact
    priority: text("priority").notNull().default("medium"),
    // verified = explicitly stated in source · inferred = derived by rule
    origin: text("origin").notNull().default("inferred"),
    col: integer("col").notNull().default(0),
    row: integer("row").notNull().default(0),
    createdAt: ts(),
  },
  (t) => [index("node_project_idx").on(t.projectId)],
);

export const decisionEdges = pgTable(
  "decision_edges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    fromId: uuid("from_id")
      .notNull()
      .references(() => decisionNodes.id, { onDelete: "cascade" }),
    toId: uuid("to_id")
      .notNull()
      .references(() => decisionNodes.id, { onDelete: "cascade" }),
    rationale: text("rationale").notNull().default(""),
    origin: text("origin").notNull().default("inferred"),
  },
  (t) => [index("edge_project_idx").on(t.projectId)],
);

/* ---------------------------------------------------------------
   Clarification questions
   --------------------------------------------------------------- */
export const clarificationQuestions = pgTable(
  "clarification_questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id").references(() => requirements.id, {
      onDelete: "set null",
    }),
    question: text("question").notNull(),
    explanation: text("explanation").notNull().default(""),
    context: text("context").notNull().default(""),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("open"), // open | answered | dismissed
    answer: text("answer"),
    answeredOrigin: text("answer_origin"), // client | user
    position: integer("position").notNull().default(0),
    createdAt: ts(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (t) => [index("q_project_idx").on(t.projectId)],
);

/* ---------------------------------------------------------------
   Project brief (versioned document)
   --------------------------------------------------------------- */
export const projectBriefs = pgTable(
  "project_briefs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    title: text("title").notNull().default("Project Brief"),
    sections: jsonb("sections").notNull().default([]),
    savedAt: timestamp("saved_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
    createdAt: ts(),
  },
  (t) => [uniqueIndex("brief_project_version_idx").on(t.projectId, t.version)],
);

/* ---------------------------------------------------------------
   Deliverables + acceptance criteria
   --------------------------------------------------------------- */
export const deliverables = pgTable(
  "deliverables",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id").references(() => requirements.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("not_started"),
    notes: text("notes").notNull().default(""),
    position: integer("position").notNull().default(0),
    createdAt: ts(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (t) => [index("del_project_idx").on(t.projectId)],
);

export const acceptanceCriteria = pgTable(
  "acceptance_criteria",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deliverableId: uuid("deliverable_id")
      .notNull()
      .references(() => deliverables.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    // suggested = machine generated until a human confirms it
    origin: text("origin").notNull().default("suggested"),
    done: boolean("done").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: ts(),
  },
  (t) => [index("ac_deliverable_idx").on(t.deliverableId)],
);

/* ---------------------------------------------------------------
   Baseline versions (immutable once approved)
   --------------------------------------------------------------- */
export const baselineVersions = pgTable(
  "baseline_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    note: text("note").notNull().default(""),
    approvedBy: uuid("approved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (t) => [uniqueIndex("baseline_project_version_idx").on(t.projectId, t.version)],
);

/* ---------------------------------------------------------------
   ScopeGuard
   --------------------------------------------------------------- */
export const scopeRequests = pgTable(
  "scope_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    baselineId: uuid("baseline_id").references(() => baselineVersions.id, {
      onDelete: "set null",
    }),
    content: text("content").notNull(),
    status: text("status").notNull().default("compared"),
    provider: text("provider").notNull().default("rule-based"),
    createdAt: ts(),
  },
  (t) => [index("scope_project_idx").on(t.projectId)],
);

export const scopeItems = pgTable(
  "scope_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => scopeRequests.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    classification: text("classification").notNull(), // included | modified | new | unclear
    requirementId: uuid("requirement_id").references(() => requirements.id, {
      onDelete: "set null",
    }),
    deliverableId: uuid("deliverable_id").references(() => deliverables.id, {
      onDelete: "set null",
    }),
    originalText: text("original_text").notNull().default(""),
    newText: text("new_text").notNull().default(""),
    explanation: text("explanation").notNull().default(""),
    impact: text("impact").notNull().default(""),
    evidence: text("evidence").notNull().default(""),
    confidence: text("confidence").notNull().default("medium"), // low | medium | high
    state: text("state").notNull().default("pending"), // pending | accepted | rejected | clarify
    promotedBriefVersion: integer("promoted_brief_version"),
    promotedAt: timestamp("promoted_at", { withTimezone: true }),
    estimatedHours: integer("estimated_hours"),
    estimatedCost: integer("estimated_cost"),
    position: integer("position").notNull().default(0),
    createdAt: ts(),
  },
  (t) => [
    index("scopeitem_project_idx").on(t.projectId),
    index("scopeitem_request_idx").on(t.requestId),
  ],
);

/* ---------------------------------------------------------------
   Client Homework / Pre-Kickoff Checklist
   --------------------------------------------------------------- */
export const clientChecklistItems = pgTable(
  "client_checklist_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    category: text("category").notNull().default("asset"), // asset | access | content | decision
    status: text("status").notNull().default("pending"), // pending | submitted | verified
    clientValue: text("client_value").notNull().default(""),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    position: integer("position").notNull().default(0),
    createdAt: ts(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (t) => [index("checklist_project_idx").on(t.projectId)],
);

/* ---------------------------------------------------------------
   Audit trail
   --------------------------------------------------------------- */
export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    detail: jsonb("detail").notNull().default({}),
    createdAt: ts(),
  },
  (t) => [index("activity_project_idx").on(t.projectId)],
);

/* ---------------------------------------------------------------
   Relations (for db.query relational API)
   --------------------------------------------------------------- */
export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  projects: many(projects),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, { fields: [projects.userId], references: [users.id] }),
  sources: many(sourceRequests),
  requirements: many(requirements),
  questions: many(clarificationQuestions),
  deliverables: many(deliverables),
  briefs: many(projectBriefs),
  baselines: many(baselineVersions),
  checklistItems: many(clientChecklistItems),
}));

export const sourceRequestsRelations = relations(
  sourceRequests,
  ({ one, many }) => ({
    project: one(projects, {
      fields: [sourceRequests.projectId],
      references: [projects.id],
    }),
    requirements: many(requirements),
  }),
);

export const requirementsRelations = relations(requirements, ({ one }) => ({
  project: one(projects, {
    fields: [requirements.projectId],
    references: [projects.id],
  }),
  source: one(sourceRequests, {
    fields: [requirements.sourceId],
    references: [sourceRequests.id],
  }),
}));

export const clarificationQuestionsRelations = relations(
  clarificationQuestions,
  ({ one }) => ({
    project: one(projects, {
      fields: [clarificationQuestions.projectId],
      references: [projects.id],
    }),
    requirement: one(requirements, {
      fields: [clarificationQuestions.requirementId],
      references: [requirements.id],
    }),
  }),
);

export const deliverablesRelations = relations(deliverables, ({ one, many }) => ({
  project: one(projects, {
    fields: [deliverables.projectId],
    references: [projects.id],
  }),
  requirement: one(requirements, {
    fields: [deliverables.requirementId],
    references: [requirements.id],
  }),
  criteria: many(acceptanceCriteria),
}));

export const acceptanceCriteriaRelations = relations(
  acceptanceCriteria,
  ({ one }) => ({
    deliverable: one(deliverables, {
      fields: [acceptanceCriteria.deliverableId],
      references: [deliverables.id],
    }),
  }),
);

export const decisionNodesRelations = relations(decisionNodes, ({ one }) => ({
  project: one(projects, {
    fields: [decisionNodes.projectId],
    references: [projects.id],
  }),
  requirement: one(requirements, {
    fields: [decisionNodes.requirementId],
    references: [requirements.id],
  }),
}));

export const decisionEdgesRelations = relations(decisionEdges, ({ one }) => ({
  from: one(decisionNodes, {
    fields: [decisionEdges.fromId],
    references: [decisionNodes.id],
  }),
  to: one(decisionNodes, {
    fields: [decisionEdges.toId],
    references: [decisionNodes.id],
  }),
}));

export const scopeRequestsRelations = relations(scopeRequests, ({ one, many }) => ({
  project: one(projects, {
    fields: [scopeRequests.projectId],
    references: [projects.id],
  }),
  items: many(scopeItems),
}));

export const scopeItemsRelations = relations(scopeItems, ({ one }) => ({
  request: one(scopeRequests, {
    fields: [scopeItems.requestId],
    references: [scopeRequests.id],
  }),
}));

export const baselineVersionsRelations = relations(
  baselineVersions,
  ({ one }) => ({
    project: one(projects, {
      fields: [baselineVersions.projectId],
      references: [projects.id],
    }),
  }),
);

export const clientChecklistItemsRelations = relations(
  clientChecklistItems,
  ({ one }) => ({
    project: one(projects, {
      fields: [clientChecklistItems.projectId],
      references: [projects.id],
    }),
  }),
);

export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type ClarificationQuestion = typeof clarificationQuestions.$inferSelect;
export type Deliverable = typeof deliverables.$inferSelect;
export type AcceptanceCriterion = typeof acceptanceCriteria.$inferSelect;
export type DecisionNode = typeof decisionNodes.$inferSelect;
export type DecisionEdge = typeof decisionEdges.$inferSelect;
export type BaselineVersion = typeof baselineVersions.$inferSelect;
export type ScopeRequest = typeof scopeRequests.$inferSelect;
export type ScopeItem = typeof scopeItems.$inferSelect;
export type SourceRequest = typeof sourceRequests.$inferSelect;
export type ProjectBrief = typeof projectBriefs.$inferSelect;
export type ClientChecklistItem = typeof clientChecklistItems.$inferSelect;
export type ActivityLog = typeof activityLogs.$inferSelect;

export { primaryKey };
