import { ALL_GAMES, ARCHIVE_GAMES, COUNTRIES, archiveSettingKey, gameSettingKey } from "@/lib/lottery/countries";
import { DEFAULT_HOME_COUNTRY } from "@/lib/lottery/homeCountry";
import { COLOR_TOKENS } from "@/lib/theme";
import { MENU_AUDIENCES } from "@/lib/auth/memberRules";

export type SettingDef = {
  key: string;
  group: string;
  label: string;
  description: string;
  kind: "bool" | "number" | "text" | "choice";
  factory: string;
  min?: number;
  max?: number;
  unit?: string;
  options?: string[];
  maxLen?: number;
  /** Regular expression source a text value must match. */
  pattern?: string;
  /** Shown as a badge when the switch has no effect yet. */
  note?: string;
};

/** Heading levels an admin can restyle: built-in size in px (16 px = 1 rem) and the weights that can be chosen. */
export const HEADING_LEVELS = [
  { tag: "h1", size: "26" },
  { tag: "h2", size: "20" },
  { tag: "h3", size: "16" },
  { tag: "h4", size: "14" },
  { tag: "h5", size: "13" },
] as const;
export const HEADING_WEIGHTS = ["400", "500", "600", "700", "800"];

const GAME_LABELS: Record<(typeof ALL_GAMES)[number], string> = {
  sg_toto: "Singapore TOTO",
  sg_4d: "Singapore 4D",
  th_glo: "Thai Government Lottery",
  my_magnum_4d: "Magnum 4D (Malaysia)",
  my_magnum_mgold: "mgold (Malaysia)",
  my_magnum_jackpot_gold: "4D Jackpot Gold (Malaysia)",
  my_magnum_life: "Magnum Life (Malaysia)",
  my_magnum_powerball: "Magnum Powerball (Malaysia, history only)",
};

/** Archive switches live on Settings > Lottery > Lottery data, not in the Settings form. */
export const LOTTERY_ARCHIVE_GROUP = "Lottery archive";

export const SETTING_DEFS: SettingDef[] = [
  { key: "site.maintenance", group: "Site", label: "Maintenance mode", description: "Shows a maintenance message to visitors. Admins can still sign in.", kind: "bool", factory: "0" },
  { key: "site.ticker", group: "Site", label: "Ticker strip", description: "Shows the strip of key numbers under the top bar.", kind: "bool", factory: "1" },
  { key: "site.tickerScroll", group: "Site", label: "Ticker scrolls", description: "Makes the ticker strip scroll slowly from right to left. It pauses when the pointer is over it, and stays still for visitors whose device asks for reduced motion.", kind: "bool", factory: "1" },
  { key: "site.tickerSeconds", group: "Site", label: "Ticker loop time", description: "Seconds the ticker takes to scroll once through all its numbers. A bigger number is slower.", kind: "number", factory: "40", min: 10, max: 300, unit: "seconds" },
  { key: "site.tickerTips", group: "Site", label: "Ticker tips and updates", description: "Adds short tips and updates after the numbers in the scrolling ticker, so the strip is never empty on a wide screen. Only used while the ticker scrolls. Edit them under Settings > General > Ticker.", kind: "bool", factory: "1" },
  { key: "site.menuAudience", group: "Site", label: "Main menu shows to", description: "Who sees the side menu and the phone tab bar. Signed-in only: visitors see the top bar with Sign in and the page they opened. Hiding the menu does not lock any page; every page can still be opened by its address.", kind: "choice", factory: "members", options: [...MENU_AUDIENCES] },
  { key: "modules.markets", group: "Market pages", label: "Markets page", description: "Turns the Markets page on or off.", kind: "bool", factory: "1" },
  { key: "modules.library", group: "Market pages", label: "Data Library page", description: "Turns the Data Library page on or off.", kind: "bool", factory: "1" },
  { key: "site.sparklines", group: "Market pages", label: "Sparklines", description: "Shows the small trend line on each row of the Markets page.", kind: "bool", factory: "1" },
  { key: "modules.lottery", group: "Lottery pages", label: "Lottery pages", description: "Turns the Lottery pages on or off. Keep off until the data is loaded.", kind: "bool", factory: "0" },
  { key: "lottery.homeCountry", group: "Lottery pages", label: "Home page country", description: "The country whose latest draw the home page shows first, for visitors who have not chosen one. A visitor's own choice is remembered in their browser and comes first.", kind: "choice", factory: DEFAULT_HOME_COUNTRY, options: COUNTRIES.map((c) => c.slug) },
  ...ALL_GAMES.map((code): SettingDef => ({
    key: gameSettingKey(code),
    group: "Lottery games",
    label: GAME_LABELS[code],
    description: "Shows this game to visitors. When off, the game is hidden from the lottery pages, its search and its picks. Signed-in team members can still open it, marked as hidden. Data collection is not affected.",
    kind: "bool",
    factory: "1",
  })),
  ...ARCHIVE_GAMES.map((code): SettingDef => ({
    key: archiveSettingKey(code),
    group: LOTTERY_ARCHIVE_GROUP,
    label: `${GAME_LABELS[code]}: third-party archive`,
    description: "Adds the third-party archive draws to this game's pages, search and statistics. Off keeps them apart. The stored draws are never changed.",
    kind: "bool",
    factory: "0",
  })),
  { key: "lottery.drawListMonths", group: "Lottery results", label: "Draw dropdown period", description: "How many months of draws the date dropdown lists, counted back from the newest draw. Older draws can still be found by typing a draw number or date in its search box. Use 0 to list every draw.", kind: "number", factory: "3", min: 0, max: 240, unit: "months" },
  { key: "lottery.gamesReplayMax", group: "Lottery results", label: "Replay my list limit", description: "How many numbers of My numbers one replay on the Games page checks. My numbers holds up to 30.", kind: "number", factory: "30", min: 1, max: 30, unit: "numbers" },
  { key: "lottery.gamesCutoff", group: "Lottery results", label: "Games cut-off", description: "Singapore time (24-hour, HH:MM) on the draw day after which a call for that draw is refused. Singapore Pools stops sales at 18:00 and draws at 18:30. A draw whose result is already stored is always refused.", kind: "text", factory: "18:00", pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" },
  { key: "lottery.gamesBots", group: "Lottery results", label: "Bots per member", description: "How many strategy bots one member can keep in the Bot Lab on the Games page.", kind: "number", factory: "3", min: 1, max: 5, unit: "bots" },
  { key: "lottery.picksSchedule", group: "Lottery picks", label: "Make pick lists", description: "When the daily job locks new data-only lists for upcoming TOTO draws. Weekly locks them on Mondays. Earlier lists are still scored every day unless this is off.", kind: "choice", factory: "daily", options: ["off", "daily", "weekly"] },
  { key: "lottery.picksDraws", group: "Lottery picks", label: "Draws ahead", description: "How many upcoming draws get lists. TOTO is drawn on Monday and Thursday.", kind: "number", factory: "2", min: 1, max: 6, unit: "draws" },
  { key: "lottery.picksSets", group: "Lottery picks", label: "Lists per draw", description: "How many lists of six numbers are locked for each draw.", kind: "number", factory: "3", min: 1, max: 10, unit: "lists" },
  { key: "alerts.threshold", group: "Alerts and accuracy", label: "Minimum accuracy", description: "Past accuracy a pattern must reach before an alert is considered.", kind: "number", factory: "90", min: 50, max: 99, unit: "%", note: "Used when alerts are built" },
  { key: "alerts.maxAccuracy", group: "Alerts and accuracy", label: "Maximum accuracy", description: "An alert fires only when past accuracy is between the minimum and this value. Leave at 100 for no upper limit.", kind: "number", factory: "100", min: 51, max: 100, unit: "%", note: "Used when alerts are built" },
  { key: "alerts.minCases", group: "Alerts and accuracy", label: "Minimum past cases", description: "A pattern needs at least this many past cases.", kind: "number", factory: "30", min: 10, max: 1000, note: "Used when alerts are built" },
  { key: "scanner.testYears", group: "Alerts and accuracy", label: "Unseen test years", description: "Years of history kept unseen when testing a pattern.", kind: "number", factory: "5", min: 1, max: 40, unit: "years", note: "Used by the scan report" },
  { key: "scanner.windowYears", group: "Alerts and accuracy", label: "History window", description: "How many past years the scanner searches for similar days before each test day.", kind: "number", factory: "15", min: 1, max: 40, unit: "years", note: "Used by the scan report" },
  { key: "admin.sessionMinutes", group: "Team sign-in", label: "Admin session length", description: "Minutes before a team member must sign in again.", kind: "number", factory: "480", min: 15, max: 1440, unit: "minutes" },
  { key: "admin.rememberAllowed", group: "Team sign-in", label: "Allow \"Keep me signed in\"", description: "Shows a \"Keep me signed in\" switch on the team sign-in page. Off hides it, every sign-in lasts the admin session length, and sign-ins that were kept end.", kind: "bool", factory: "1" },
  { key: "admin.rememberDays", group: "Team sign-in", label: "Keep me signed in for", description: "How long a sign-in lasts when \"Keep me signed in\" is on. Lowering it also shortens sign-ins already kept. \"Sign out all devices\" on the Profile page ends them early.", kind: "number", factory: "30", min: 1, max: 90, unit: "days" },
  { key: "admin.twoStep", group: "Team sign-in", label: "Require two-step sign-in", description: "Off by default. When on, team members without an authenticator app are sent to set it up before they can use the admin area. Members who set it up always give a code at sign-in, and can turn their own two-step off with their password.", kind: "bool", factory: "0" },
  { key: "lang.th", group: "Languages", label: "Thai", description: "Shows the Thai language switch on public pages.", kind: "bool", factory: "1", note: "Draft translation, needs a native review" },
  ...HEADING_LEVELS.flatMap(({ tag, size }): SettingDef[] => [
    { key: `font.${tag}Size`, group: "Fonts", label: `${tag.toUpperCase()} size`, description: `Text size of ${tag.toUpperCase()} headings across the site. The site converts px to rem (16 px = 1 rem), so browser text-size settings still apply.`, kind: "number", factory: size, min: 10, max: 72, unit: "px" },
    { key: `font.${tag}Weight`, group: "Fonts", label: `${tag.toUpperCase()} weight`, description: `How bold ${tag.toUpperCase()} headings are. 400 is regular, 600 semi-bold, 800 extra bold.`, kind: "choice", factory: "600", options: HEADING_WEIGHTS },
  ]),
  { key: "theme.appName", group: "Theme", label: "App name", description: "Shown as the text wordmark until a logo is uploaded.", kind: "text", factory: "Predictoq", maxLen: 40 },
  { key: "theme.primary", group: "Theme", label: "Primary color", description: "Buttons, active tabs and the toggle. Must stay readable.", kind: "text", factory: "#5b8def", pattern: "^#[0-9a-fA-F]{6}$" },
  ...(["dark", "light"] as const).flatMap((mode) =>
    COLOR_TOKENS.map((c): SettingDef => ({
      key: `theme.${mode}.${c.name}`,
      group: "Theme",
      label: `${c.label} (${mode})`,
      description: c.help,
      kind: "text",
      factory: c[mode],
      maxLen: 7,
      pattern: "^#[0-9a-fA-F]{6}$",
    })),
  ),
  { key: "theme.mode", group: "Theme", label: "Default color mode", description: "The look new visitors get.", kind: "choice", factory: "dark", options: ["dark", "light"] },
  { key: "theme.logoMaxKb", group: "Theme", label: "Largest logo file", description: "Uploads above this size are refused.", kind: "number", factory: "200", min: 20, max: 900, unit: "KB" },
  { key: "pages.keepVersions", group: "Builder settings", label: "Versions kept per page", description: "Published versions kept for each page and language. Older ones are removed when a page is published again. The newest is always kept.", kind: "number", factory: "50", min: 5, max: 500, unit: "versions" },
  { key: "blog.perPage", group: "Builder settings", label: "Blog posts per page", description: "How many posts the blog list (/blog) shows before the next-page link.", kind: "number", factory: "10", min: 3, max: 50, unit: "posts" },
  { key: "media.maxKb", group: "Builder settings", label: "Largest picture in Media", description: "Biggest file Settings > Website > Media accepts (PNG, JPEG or SVG). Smaller pictures load faster on phones.", kind: "number", factory: "1024", min: 50, max: 2048, unit: "KB" },
  { key: "pages.binDays", group: "Builder settings", label: "Recycle bin keeps", description: "Deleted pages and posts stay in the recycle bin this many days, then they are removed for good with all their versions.", kind: "number", factory: "30", min: 1, max: 365, unit: "days" },
  { key: "pages.lockMinutes", group: "Builder settings", label: "Editing lock", description: "One person edits a page at a time. The lock ends this many minutes after the editor was closed, or the computer slept.", kind: "number", factory: "3", min: 1, max: 30, unit: "minutes" },
  { key: "dashboard.on", group: "My Dashboard", label: "My Dashboard", description: "Signed-in people get My Dashboard and a star on markets and lottery games to follow them. Off hides the dashboard and the stars; saved stars and layouts are kept.", kind: "bool", factory: "1" },
  { key: "dashboard.maxFavorites", group: "My Dashboard", label: "Most stars per person", description: "How many markets and lottery games one person can star. Keeps the dashboard light on shared hosting.", kind: "number", factory: "50", min: 5, max: 200, unit: "stars" },
  { key: "members.picks", group: "Members only", label: "Pick lists for members only", description: "Visitors see \"Sign in to use this\" on the lottery pick lists page instead of the lists.", kind: "bool", factory: "0" },
  { key: "members.search", group: "Members only", label: "Number search for members only", description: "Visitors see \"Sign in to use this\" in place of the number search boxes on lottery game pages. The search itself refuses visitors too.", kind: "bool", factory: "0" },
  { key: "members.games", group: "Members only", label: "Lottery games for members only", description: "Visitors see \"Sign in to use this\" on the lottery Games pages (Replay my list, Spot the real draw, Birthday finder). The games themselves refuse visitors too.", kind: "bool", factory: "1" },
  { key: "customer.termsVersion", group: "Customer login", label: "Terms version", description: "Version of the Terms and Disclaimer that new customers accept when they create an account. It is stored with each acceptance.", kind: "text", factory: "2026-12-11", maxLen: 20, pattern: "^[A-Za-z0-9._-]{1,20}$" },
  { key: "customer.sessionDays", group: "Customer login", label: "Customer sign-in lasts", description: "Days before a signed-in customer has to sign in again.", kind: "number", factory: "30", min: 1, max: 365, unit: "days" },
  { key: "login.telegram", group: "Customer login", label: "Telegram login", description: "Let customers sign in with Telegram.", kind: "bool", factory: "0", note: "Not connected yet" },
  { key: "login.line", group: "Customer login", label: "LINE login", description: "Let customers sign in with LINE.", kind: "bool", factory: "0", note: "Not connected yet" },
  { key: "login.google", group: "Customer login", label: "Google login", description: "Let customers sign in with Google.", kind: "bool", factory: "0", note: "Not connected yet" },
  { key: "login.facebook", group: "Customer login", label: "Facebook login", description: "Let customers sign in with Facebook.", kind: "bool", factory: "0", note: "Not connected yet" },
  { key: "login.apple", group: "Customer login", label: "Apple login", description: "Let customers sign in with Apple.", kind: "bool", factory: "0", note: "Not connected yet" },
];

export function findDef(key: string): SettingDef | undefined {
  return SETTING_DEFS.find((d) => d.key === key);
}

export type Validation = { ok: true; value: string } | { ok: false; error: string; code?: string; args?: Record<string, string | number> };

/** Checks a submitted value against the setting's type and allowed range. */
export function validateSetting(def: SettingDef, raw: string): Validation {
  if (def.kind === "bool") {
    if (raw === "1" || raw === "0") return { ok: true, value: raw };
    return { ok: false, error: `${def.label}: must be on or off`, code: "mustBool" };
  }
  if (def.kind === "choice") {
    return def.options?.includes(raw) ? { ok: true, value: raw } : { ok: false, error: `${def.label}: choose one of ${(def.options ?? []).join(", ")}`, code: "choose", args: { options: (def.options ?? []).join(", ") } };
  }
  if (def.kind === "text") {
    const value = raw.trim();
    if (value.length === 0) return { ok: false, error: `${def.label}: cannot be empty`, code: "empty" };
    if (def.maxLen !== undefined && value.length > def.maxLen) return { ok: false, error: `${def.label}: at most ${def.maxLen} characters`, code: "maxLen", args: { n: def.maxLen } };
    if (def.pattern !== undefined && !new RegExp(def.pattern).test(value)) return { ok: false, error: `${def.label}: not in the expected format`, code: "format" };
    return { ok: true, value: def.key === "theme.primary" || /^theme\.(dark|light)\./.test(def.key) ? value.toLowerCase() : value };
  }
  const text = raw.trim();
  if (!/^-?\d+(\.\d+)?$/.test(text)) return { ok: false, error: `${def.label}: must be a number`, code: "number" };
  const n = Number(text);
  if (def.min !== undefined && n < def.min) return { ok: false, error: `${def.label}: must be at least ${def.min}`, code: "min", args: { n: def.min } };
  if (def.max !== undefined && n > def.max) return { ok: false, error: `${def.label}: must be at most ${def.max}`, code: "max", args: { n: def.max } };
  return { ok: true, value: String(n) };
}

/** The alert range must be a real range: the maximum cannot be below the minimum. Returns an error text or null. */
export function checkAccuracyRange(min: number, max: number): string | null {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return "Accuracy range: minimum and maximum must be numbers";
  if (max < min) return `Maximum accuracy (${max}%) cannot be lower than minimum accuracy (${min}%)`;
  return null;
}

/** Groups edited on their own page, not in the Settings form. Languages: the language switches sit on the Languages page. */
export const HIDDEN_GROUPS = ["Theme", "Languages", LOTTERY_ARCHIVE_GROUP];

export function groupedDefs(skip: string[] = []): { group: string; defs: SettingDef[] }[] {
  const out: { group: string; defs: SettingDef[] }[] = [];
  for (const def of SETTING_DEFS) {
    if (skip.includes(def.group)) continue;
    const hit = out.find((g) => g.group === def.group);
    if (hit) hit.defs.push(def);
    else out.push({ group: def.group, defs: [def] });
  }
  return out;
}

/** URL-safe tab name for a settings group: "Alerts and accuracy" -> "alerts-and-accuracy". */
export function groupSlug(group: string): string {
  return group.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** The three Settings tabs, in the order shown. Each visible settings group sits in exactly one of them. */
export const SETTING_CATEGORIES = ["general", "markets", "lottery", "website"] as const;
export type SettingCategory = (typeof SETTING_CATEGORIES)[number];

/** Tab of each visible group. A new group must be added here; settingsTabs.test.ts fails until it is. */
export const GROUP_CATEGORY: Record<string, SettingCategory> = {
  Site: "general",
  "Team sign-in": "general",
  Languages: "general",
  Fonts: "general",
  "Customer login": "general",
  "Members only": "general",
  "My Dashboard": "general",
  "Builder settings": "website",
  "Market pages": "markets",
  "Alerts and accuracy": "markets",
  "Lottery pages": "lottery",
  "Lottery games": "lottery",
  "Lottery results": "lottery",
  "Lottery picks": "lottery",
};

export function isSettingCategory(value: string | undefined): value is SettingCategory {
  return SETTING_CATEGORIES.some((c) => c === value);
}

/** Tab of a group. A group missing from GROUP_CATEGORY shows under General instead of vanishing (the test still fails). */
export function categoryOf(group: string): SettingCategory {
  return GROUP_CATEGORY[group] ?? "general";
}

/** Settings by tab, then by group, in definition order. */
export function categorisedDefs(skip: string[] = []): { category: SettingCategory; groups: { group: string; defs: SettingDef[] }[] }[] {
  const groups = groupedDefs(skip);
  return SETTING_CATEGORIES.map((category) => ({ category, groups: groups.filter((g) => categoryOf(g.group) === category) }));
}
