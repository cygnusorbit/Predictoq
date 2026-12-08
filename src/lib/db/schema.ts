import {
  datetime,
  date,
  decimal,
  index,
  int,
  mediumtext,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const sources = mysqlTable("sources", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  // Human-readable official page. https only, never an API key (checked in library code).
  pageUrl: varchar("page_url", { length: 500 }).notNull(),
  license: varchar("license", { length: 500 }).notNull().default(""),
  schedule: varchar("schedule", { length: 200 }).notNull().default(""),
  timezone: varchar("timezone", { length: 60 }).notNull().default("UTC"),
});

export const series = mysqlTable("series", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  unit: varchar("unit", { length: 40 }).notNull().default(""),
  marketTimezone: varchar("market_timezone", { length: 60 }).notNull().default("UTC"),
  sourceId: int("source_id").notNull(),
});

export const observations = mysqlTable(
  "observations",
  {
    id: int("id").autoincrement().primaryKey(),
    seriesId: int("series_id").notNull(),
    obsDate: date("obs_date", { mode: "string" }).notNull(),
    value: decimal("value", { precision: 18, scale: 6, mode: "string" }).notNull(),
    sourceId: int("source_id").notNull(),
    collectedAt: datetime("collected_at", { mode: "string" }).notNull(),
  },
  (t) => [
    uniqueIndex("uniq_obs").on(t.seriesId, t.obsDate, t.sourceId),
    index("idx_obs_collected").on(t.seriesId, t.collectedAt),
  ],
);

export const observationRevisions = mysqlTable("observation_revisions", {
  id: int("id").autoincrement().primaryKey(),
  observationId: int("observation_id").notNull(),
  oldValue: decimal("old_value", { precision: 18, scale: 6, mode: "string" }).notNull(),
  newValue: decimal("new_value", { precision: 18, scale: 6, mode: "string" }).notNull(),
  seenAt: datetime("seen_at", { mode: "string" }).notNull(),
});

export const collectorRuns = mysqlTable("collector_runs", {
  id: int("id").autoincrement().primaryKey(),
  collector: varchar("collector", { length: 60 }).notNull(),
  startedAt: datetime("started_at", { mode: "string" }).notNull(),
  finishedAt: datetime("finished_at", { mode: "string" }),
  status: varchar("status", { length: 20 }).notNull(),
  rowsAdded: int("rows_added").notNull().default(0),
  message: text("message"),
});

export const dataFlags = mysqlTable("data_flags", {
  id: int("id").autoincrement().primaryKey(),
  seriesId: int("series_id"),
  obsDate: date("obs_date", { mode: "string" }),
  kind: varchar("kind", { length: 30 }).notNull(),
  detail: text("detail"),
  createdAt: datetime("created_at", { mode: "string" }).notNull(),
});

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 200 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull().default(""),
  role: varchar("role", { length: 20 }).notNull().default("customer"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  // scrypt hash, only for team accounts. Customers never have a password.
  passwordHash: varchar("password_hash", { length: 300 }),
  // Two-step sign-in: the secret is stored encrypted; recovery codes only as hashes (JSON list).
  totpSecret: varchar("totp_secret", { length: 200 }),
  totpEnabled: int("totp_enabled").notNull().default(0),
  totpLastStep: int("totp_last_step"),
  recoveryHashes: varchar("recovery_hashes", { length: 1000 }),
  createdAt: datetime("created_at", { mode: "string" }).notNull(),
  lastLoginAt: datetime("last_login_at", { mode: "string" }),
});

export const settings = mysqlTable("settings", {
  settingKey: varchar("setting_key", { length: 100 }).primaryKey(),
  value: varchar("value", { length: 500 }).notNull(),
  adminDefault: varchar("admin_default", { length: 500 }),
  updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
  updatedBy: varchar("updated_by", { length: 200 }).notNull().default(""),
});

export const auditLog = mysqlTable(
  "audit_log",
  {
    id: int("id").autoincrement().primaryKey(),
    at: datetime("at", { mode: "string" }).notNull(),
    actor: varchar("actor", { length: 200 }).notNull(),
    action: varchar("action", { length: 60 }).notNull(),
    target: varchar("target", { length: 200 }).notNull().default(""),
    detail: text("detail"),
  },
  (t) => [index("idx_audit_at").on(t.at)],
);

export const brandAssets = mysqlTable("brand_assets", {
  id: int("id").autoincrement().primaryKey(),
  kind: varchar("kind", { length: 20 }).notNull(),
  mime: varchar("mime", { length: 40 }).notNull(),
  dataBase64: mediumtext("data_base64").notNull(),
  bytes: int("bytes").notNull(),
  // 1 for the version in use. Older versions stay for roll-back.
  isActive: int("is_active").notNull().default(0),
  createdAt: datetime("created_at", { mode: "string" }).notNull(),
  createdBy: varchar("created_by", { length: 200 }).notNull().default(""),
});
