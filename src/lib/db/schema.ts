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
  primaryKey,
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
  // Optional since 0.0.35: a customer who signs in with Telegram has no email. Team accounts always have one.
  email: varchar("email", { length: 200 }).unique(),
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
  // Goes up by one to end every session of this user on every device ("Sign out all devices", suspend, two-step reset).
  sessionVersion: int("session_version").notNull().default(0),
});

/** Sign-in accounts linked to a user, one row per provider account (Telegram, Google, LINE and so on; "dev" is the localhost test sign-in). */
export const userIdentities = mysqlTable(
  "user_identities",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    provider: varchar("provider", { length: 20 }).notNull(),
    providerUserId: varchar("provider_user_id", { length: 200 }).notNull(),
    linkedAt: datetime("linked_at", { mode: "string" }).notNull(),
  },
  (t) => [uniqueIndex("uniq_identity").on(t.provider, t.providerUserId), index("idx_identity_user").on(t.userId)],
);

/** Terms, disclaimer and age confirmations: which version a user accepted and when. Insert-only (filled from Phase A2). */
export const consents = mysqlTable(
  "consents",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    document: varchar("document", { length: 30 }).notNull(),
    version: varchar("version", { length: 20 }).notNull(),
    acceptedAt: datetime("accepted_at", { mode: "string" }).notNull(),
  },
  (t) => [index("idx_consent_user").on(t.userId)],
);

/** Site builder pages (Settings > Website > Pages). The address is predictoq.com/<slug>. */
export const pages = mysqlTable("pages", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  title: varchar("title", { length: 200 }).notNull(),
  // "page" is served at /<slug>; "header" and "footer" are the site-wide areas (Settings > Website > Menus); "post" is a blog post.
  kind: varchar("kind", { length: 10 }).notNull().default("page"),
  createdBy: int("created_by").notNull(),
  createdAt: datetime("created_at", { mode: "string" }).notNull(),
  updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
  updatedBy: int("updated_by").notNull(),
  // One editor at a time: who has the editor open, renewed while it stays open.
  lockedBy: int("locked_by"),
  lockedAt: datetime("locked_at", { mode: "string" }),
  deletedAt: datetime("deleted_at", { mode: "string" }),
  // Blog (Phase B4): copied from the English version when it is published, so the blog list needs no page data.
  category: varchar("category", { length: 40 }).notNull().default(""),
  excerpt: varchar("excerpt", { length: 300 }).notNull().default(""),
  firstPublishedAt: datetime("first_published_at", { mode: "string" }),
});

/** The working copy of a page, one per language. Publishing copies it into page_versions. */
export const pageDrafts = mysqlTable(
  "page_drafts",
  {
    id: int("id").autoincrement().primaryKey(),
    pageId: int("page_id").notNull(),
    lang: varchar("lang", { length: 5 }).notNull(),
    // Puck page data as JSON, checked by checkPageData() before it is stored.
    data: mediumtext("data").notNull(),
    hash: varchar("hash", { length: 64 }).notNull(),
    updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
    updatedBy: int("updated_by").notNull(),
    // Scheduled publishing (Phase B7): this exact draft (hash) goes live at publishAt (UTC), as publishBy.
    // Saving a different draft cancels the schedule, so nothing unchecked can slip through.
    publishAt: datetime("publish_at", { mode: "string" }),
    publishBy: int("publish_by"),
    publishHash: varchar("publish_hash", { length: 64 }),
    publishAccept: int("publish_accept").notNull().default(0),
  },
  (t) => [uniqueIndex("uniq_page_draft").on(t.pageId, t.lang), index("idx_draft_publish_at").on(t.publishAt)],
);

/** Published versions. The newest one per page and language is live; older ones can be restored as a draft. */
export const pageVersions = mysqlTable(
  "page_versions",
  {
    id: int("id").autoincrement().primaryKey(),
    pageId: int("page_id").notNull(),
    lang: varchar("lang", { length: 5 }).notNull(),
    data: mediumtext("data").notNull(),
    hash: varchar("hash", { length: 64 }).notNull(),
    publishedAt: datetime("published_at", { mode: "string" }).notNull(),
    publishedBy: int("published_by").notNull(),
  },
  (t) => [index("idx_page_version").on(t.pageId, t.lang, t.id)],
);

/** Main menu (side menu and phone tab bar) and footer menu items, edited in Settings > Website > Menus. */
export const menuItems = mysqlTable(
  "menu_items",
  {
    id: int("id").autoincrement().primaryKey(),
    // "main" or "footer"
    location: varchar("location", { length: 10 }).notNull(),
    position: int("position").notNull(),
    labelEn: varchar("label_en", { length: 60 }).notNull(),
    // Empty means: show the English label.
    labelTh: varchar("label_th", { length: 60 }).notNull().default(""),
    href: varchar("href", { length: 300 }).notNull(),
    // Phone tab bar icon: home, chart, book, ticket or none.
    icon: varchar("icon", { length: 10 }).notNull().default("none"),
    // all, visitors, members or team
    showTo: varchar("show_to", { length: 10 }).notNull().default("all"),
    updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
    updatedBy: int("updated_by").notNull(),
  },
  (t) => [index("idx_menu_location").on(t.location, t.position)],
);

export const settings = mysqlTable("settings", {
  settingKey: varchar("setting_key", { length: 100 }).primaryKey(),
  value: varchar("value", { length: 500 }).notNull(),
  adminDefault: varchar("admin_default", { length: 500 }),
  updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
  updatedBy: varchar("updated_by", { length: 200 }).notNull().default(""),
});

/** Tips and updates shown after the numbers in the scrolling ticker. Edited in Settings > General > Ticker. */
export const tickerNotes = mysqlTable("ticker_notes", {
  id: int("id").autoincrement().primaryKey(),
  // "tip" or "update"
  kind: varchar("kind", { length: 10 }).notNull().default("tip"),
  textEn: varchar("text_en", { length: 200 }).notNull(),
  // Empty means: show the English text.
  textTh: varchar("text_th", { length: 400 }).notNull().default(""),
  enabled: int("enabled").notNull().default(1),
  // "" (always), "lottery" (lottery pages on) or "malaysia" (lottery on and a Malaysian game on).
  requires: varchar("requires", { length: 20 }).notNull().default(""),
  startsOn: date("starts_on", { mode: "string" }),
  endsOn: date("ends_on", { mode: "string" }),
  sortOrder: int("sort_order").notNull().default(0),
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

// ---- Lottery module (Plan 4) ----

export const lotteryGames = mysqlTable("lottery_games", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  country: varchar("country", { length: 2 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  timezone: varchar("timezone", { length: 60 }).notNull(),
  sourceName: varchar("source_name", { length: 200 }).notNull(),
  sourceUrl: varchar("source_url", { length: 500 }).notNull(),
});

export const lotteryDraws = mysqlTable(
  "lottery_draws",
  {
    id: int("id").autoincrement().primaryKey(),
    gameId: int("game_id").notNull(),
    // Official draw number for Singapore, the draw date for Thailand.
    drawKey: varchar("draw_key", { length: 30 }).notNull(),
    drawDate: date("draw_date", { mode: "string" }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("verified"),
    // JSON text: jackpot and prize groups (TOTO), period numbers (Thailand).
    details: mediumtext("details").notNull(),
    collectedAt: datetime("collected_at", { mode: "string" }).notNull(),
  },
  (t) => [
    uniqueIndex("uniq_lottery_draw").on(t.gameId, t.drawKey),
    index("idx_lottery_draw_date").on(t.gameId, t.drawDate),
  ],
);

export const lotteryResults = mysqlTable(
  "lottery_results",
  {
    id: int("id").autoincrement().primaryKey(),
    drawId: int("draw_id").notNull(),
    // main, additional (TOTO); first, second, third, starter, consolation (4D); first..fifth, last2, last3f, last3b, near1 (Thailand).
    tier: varchar("tier", { length: 20 }).notNull(),
    position: int("position").notNull(),
    value: varchar("value", { length: 12 }).notNull(),
    prizeAmount: decimal("prize_amount", { precision: 18, scale: 2, mode: "string" }),
  },
  (t) => [
    uniqueIndex("uniq_lottery_result").on(t.drawId, t.tier, t.position),
    index("idx_lottery_result_value").on(t.tier, t.value),
  ],
);

// Picks are written before a draw and locked; scored after the official result is stored.
export const lotteryPickSets = mysqlTable(
  "lottery_pick_sets",
  {
    id: int("id").autoincrement().primaryKey(),
    gameId: int("game_id").notNull(),
    targetDate: date("target_date", { mode: "string" }).notNull(),
    method: varchar("method", { length: 20 }).notNull(), // "ai_data" or "data_only"
    numbers: varchar("numbers", { length: 200 }).notNull(), // text, space separated
    reason: text("reason").notNull(),
    lockedAt: datetime("locked_at", { mode: "string" }).notNull(),
    matched: int("matched"), // filled by scoring
    scoredAt: datetime("scored_at", { mode: "string" }),
  },
  (t) => [index("idx_lottery_pick_target").on(t.gameId, t.targetDate)],
);

/**
 * Calls of the Games page for future draws: "Call the Next Draw" (kind next_draw: five numbers) and "Digit Forecast"
 * (kind digit: calls on the next first prize). One row per member, game, kind and draw. Locked before the cut-off, never edited.
 */
export const gameEntries = mysqlTable(
  "game_entries",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    game: varchar("game", { length: 20 }).notNull(),
    kind: varchar("kind", { length: 12 }).notNull(),
    drawDate: date("draw_date", { mode: "string" }).notNull(),
    calls: varchar("calls", { length: 200 }).notNull(), // space separated
    lockedAt: datetime("locked_at", { mode: "string" }).notNull(),
    points: int("points"), // filled by scoring
    detail: text("detail"), // JSON: which calls hit
    scoredAt: datetime("scored_at", { mode: "string" }),
  },
  (t) => [
    uniqueIndex("uniq_game_entry").on(t.userId, t.game, t.kind, t.drawDate),
    index("idx_game_entry_draw").on(t.game, t.drawDate),
  ],
);

/** Strategy bots of the Games page. userId 0 holds the two house bots (Random Bot, Data Bot). */
export const gameBots = mysqlTable(
  "game_bots",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    game: varchar("game", { length: 20 }).notNull(),
    name: varchar("name", { length: 40 }).notNull(),
    strategy: varchar("strategy", { length: 16 }).notNull(),
    param: varchar("param", { length: 8 }), // birthday bots: DDMM
    active: int("active").notNull().default(1),
    createdAt: datetime("created_at", { mode: "string" }).notNull(),
  },
  (t) => [index("idx_game_bot_user").on(t.userId, t.game)],
);

/** Numbers a bot locked for one draw, scored like a member's entry. */
export const gameBotEntries = mysqlTable(
  "game_bot_entries",
  {
    id: int("id").autoincrement().primaryKey(),
    botId: int("bot_id").notNull(),
    drawDate: date("draw_date", { mode: "string" }).notNull(),
    numbers: varchar("numbers", { length: 200 }).notNull(),
    lockedAt: datetime("locked_at", { mode: "string" }).notNull(),
    points: int("points"),
    scoredAt: datetime("scored_at", { mode: "string" }),
  },
  (t) => [uniqueIndex("uniq_game_bot_entry").on(t.botId, t.drawDate), index("idx_game_bot_entry_date").on(t.drawDate)],
);

/** League name of a member. Nobody appears in a table until they switch showInLeague on. */
export const gameProfiles = mysqlTable("game_profiles", {
  userId: int("user_id").primaryKey(),
  displayName: varchar("display_name", { length: 30 }),
  showInLeague: int("show_in_league").notNull().default(0),
});

/** "My numbers" lists of a signed-in customer, one row per list (the same key the browser uses, e.g. predictoq.4d.numbers). Phase A3. */
export const myNumbers = mysqlTable(
  "my_numbers",
  {
    userId: int("user_id").notNull(),
    listKey: varchar("list_key", { length: 80 }).notNull(),
    items: text("items").notNull(),
    updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listKey] })],
);

/** Stars: markets (series code) and lottery games (game code) a signed-in person follows. Phase A4. */
export const favorites = mysqlTable(
  "favorites",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    kind: varchar("kind", { length: 10 }).notNull(),
    ref: varchar("ref", { length: 40 }).notNull(),
    position: int("position").notNull().default(0),
    createdAt: datetime("created_at", { mode: "string" }).notNull(),
  },
  (t) => [uniqueIndex("uniq_favorite").on(t.userId, t.kind, t.ref)],
);

/** "My Dashboard" layout of one person: which widgets show, in which order (JSON). Phase A4. */
export const dashboardLayouts = mysqlTable("dashboard_layouts", {
  userId: int("user_id").primaryKey(),
  layout: text("layout").notNull(),
  updatedAt: datetime("updated_at", { mode: "string" }).notNull(),
});

/** Pictures for builder pages (Settings > Website > Media, Phase B6), served at /media/<id>. Checked by content on upload. */
export const media = mysqlTable("media", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  alt: varchar("alt", { length: 300 }).notNull().default(""),
  mime: varchar("mime", { length: 40 }).notNull(),
  dataBase64: mediumtext("data_base64").notNull(),
  bytes: int("bytes").notNull(),
  width: int("width"),
  height: int("height"),
  createdAt: datetime("created_at", { mode: "string" }).notNull(),
  createdBy: varchar("created_by", { length: 200 }).notNull().default(""),
});
