=== Predictoq ===
Stable tag: 0.0.44
Requires: Node.js 22 or newer, MySQL 8
License: Private, all rights reserved
Repository: https://github.com/cygnusorbit/Predictoq

Forecasting and analytics tool. It collects official dated numbers every day, compares today with about ten years of similar days, and sends an alert when the past accuracy of a pattern reaches a threshold. It is a prediction tool, not gambling.

== Description ==

Predictoq is a data farm plus a daily scanner for futures and commodities.

How it works:
1. Collectors read official sources once a day (numbers and dates only, no news text).
2. Every number is stored with the day it describes (obsDate) and the time we learned it (collectedAt), so past scans never see data that was published later.
3. A scanner (coming in Plan 2) looks for similar past days and measures how often the pattern was right, with the number of cases shown.
4. When accuracy reaches the admin threshold (default 90%), an alert is sent to Telegram with entry, exit, hold limit, accuracy and case count.
5. An AI advisor (Claude and Gemini) gives a final check. If the AI is offline, the alert says so and nothing glows.

Planned modules: Telegram alerts, web app (Today, Markets, Record, Settings, Admin, Data Library), user dashboard with widgets, lottery module "for fun", virtual tokens and referrals, social login, many languages, subscriptions, later stocks, ETFs and indexes.

== Rules of the project ==

* All data must be official. Never guess, estimate or fill a missing number.
* Every number links to its official source through the Data Library. A source link is a public https page and never contains an API key or token.
* A source failure writes nothing and is reported. It never writes zero.
* Values are stored as DECIMAL(18,6). All times are stored in UTC.
* Every setting has a factory default, an admin default and "make default".
* Every user-facing string comes from messages/<lang>.json. Launch languages: English and Thai. A missing key falls back to English.
* Lottery picks are labelled "AI-suggested picks, based on past data", always shown with the chance baseline, and never promised as predictions.
* Alerts for oil and gas based on spot prices say they are based on EIA spot prices, not exchange futures.
* CME and gold data stay off until a license decision is made.

== Tech stack ==

* TypeScript (strict), Node.js, ESM
* MySQL 8 with Drizzle ORM and mysql2 (hosting target: Hostinger Premium shared hosting)
* Vitest for tests
* use-intl / next-intl for messages (English and Thai)
* tsx to run scripts
* Telegram Bot API for notes and alerts
* Next.js App Router (web shell with /api/health; pages come in Plan 3)
* Planned: Auth.js for login

== Project structure ==

* src/lib/db/        schema, client, migrations runner
* src/lib/store.ts   point-in-time store: upsertObservation, asOf, registerSource
* src/lib/library.ts Data Library query (every series with its official source link)
* src/lib/http.ts    httpGet with retries, SourceUnavailable
* src/lib/runner.ts  runs collectors, logs every run
* src/lib/collectors/ collector plug-ins (EIA, USDA NASS and CFTC done)
* src/lib/checks.ts  gaps, large jumps and bad-link checks
* src/lib/health.ts, notify.ts, i18n.ts  health note, Telegram, translations
* src/app/           Next.js pages and /api/health
* src/scanner/       Plan 2 scanner and backtester (pure functions, no database or web code)
* scripts/           daily.ts, migrate.ts, seed-library.ts
* tools/             hosting-check.ts
* messages/          en.json, th.json
* backup/            update_version.py (version, changelog, commit, tag, push)
* .patch-backups/    test runner scripts, setup script and patch files (not pushed to git)

== Setup ==

1. Install packages (one time): bash .patch-backups/setup.sh
2. Copy .env.example to .env and fill in: database settings, EIA_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, HEALTH_TOKEN, CRON_TOKEN. Never commit .env.
3. Create the database tables: npm run migrate
4. Register the sources and series: npx tsx scripts/seed-library.ts
5. Run the daily job. Either npm run daily, or call the protected address from a Hostinger cron job once a day, after the source's usual release time:
   curl -fsS -X POST -H "x-cron-token: YOUR_CRON_TOKEN" https://YOUR-SITE/api/cron/daily
   (answers 200 ok, 500 if a collector failed, 409 if a run is already going, 403 for a wrong token)

== Running tests ==

Tests use a separate database (predictor_test) in a MySQL 8 Docker container on port 3307. Settings live in .env.test and tests empty its tables, so never point it at real data.

* One run: bash .patch-backups/run-tests.sh (results are saved to .patch-backups/test-output.txt)
* Keep running while editing: bash .patch-backups/watch-tests.sh

== Releasing a version ==

1. Update the changelog in this file (section below).
2. From the project folder run: python3 backup/update_version.py "Commit message" 0.0.2
   It updates the version in package.json and readme.txt, commits, tags working-stable-v<version>, creates a backup branch and pushes to main.

== Data sources ==

Wave 1 (free and official):
* EIA: WTI spot and Henry Hub spot prices (collector built; routes and key confirmed by a live run on 2026-12-08)
* USDA NASS Quick Stats: weekly corn crop condition (collector built, needs NASS_API_KEY)
* CFTC Commitments of Traders: weekly positioning, Tuesday data released Friday (collector built, no key needed)

Deferred: CME Group and gold (data use is licensed), weather agencies (terms to check).
Lottery order: Singapore, Malaysia and Thailand first, then the rest of Asia. Malaysia needs a legal check first.

== Status (Plan 1: data foundation) ==

Built and passing (about 100 tests): schema and migrations, point-in-time store, Data Library query, collector runner, EIA, USDA NASS and CFTC collectors, data checks, Telegram health note (English and Thai), daily script.

Still open:
* Run tools/hosting-check.ts on the Hostinger plan (cron, Node version, memory, MySQL, outbound access to api.eia.gov).
* Run the type check: npx tsc --noEmit
* Extend the market holiday list beyond 2026 and re-check each date against real data.
* Per-series official page links in the Data Library.

== Frequently asked questions ==

= Is this gambling? =
No. It is a forecasting and analytics tool. The lottery module is for fun and always shows the chance baseline.

= Why is the folder or database still called "predictor"? =
The project was renamed from Predictor to Predictoq. The test database and Docker container names were kept to avoid breaking the setup.

== Changelog ==

= 0.0.44 =
* Home page: a "Latest lottery draw" section above the Markets snapshot, with a country menu (Singapore, Thailand, Malaysia). It shows the latest draw of every shown game of the chosen country. The country is in the address (/?country=sg), so it can be shared; with JavaScript off the menu is a row of links. The section is hidden while Settings > Lottery > Lottery pages is off, and a country whose games are all switched off is not listed.
* Which country opens: the address first, then the visitor's last choice (cookie pq_country, a functional cookie that holds only a country code, kept one year), then the new setting Settings > Lottery > Lottery pages > Home page country (default Thailand), then the first shown country. The rule is pickHomeCountry in src/lib/lottery/homeCountry.ts (tested). Thai text for the new menu and setting is a draft for review.
* A game card now says when its newest stored draw is older than the game's normal gap (the same rule as the daily freshness note, assessGame in freshness.ts). It shows on the home page and on the Lottery page. English and Thai.
* One game card for both pages: src/components/LotteryGameCard.tsx, with its data from getGameCards() in src/lib/lottery/cards.ts. The Lottery page looks the same as before. The menu (src/components/CountryMenu.tsx) reuses the draw picker look (.drawpicker, .combo); two small CSS rules were added to globals.css.
* No countdown and no "next draw" date: the draw calendars are not verified yet. No database change.

= 0.0.43 =
* Games page made easier to understand (Singapore 4D): four tabs instead of six. Play (a three-step "How to play" strip, the next draw and whether your numbers are locked, step 1 "Pick 5 numbers", step 2 "Bonus picks" (the old Digit Forecast), your latest results, and a "How scoring works" fold-out with the points table), Scoreboard (Beat the bots, Leaderboard and Badges on one page), My results, and Practice (unchanged). Old links such as ?g=next, ?g=digit, ?g=bots, ?g=league and ?g=calls open the matching new tab.
* Plain wording in English and Thai: "pick" instead of "call", "Beat the bots" instead of "Bot Lab", "Leaderboard" instead of "League". No countdown timer: the page only states when picks close.
* Fixed: the Digit Forecast style used the class name digitrow, which the number search already uses, so the number search boxes and buttons on the Results page were laid out wrongly. The row is now forecastrow.
* Fixed alignment on the Games page: buttons now sit flush left with their forms, the League table's rank column is narrow, the Bot table's last column is compact, and Spot the real draw shows four cards as a 2 by 2 grid.
* First-time help on the Play tab: a short welcome for members with no picks yet (the Got it button hides it for good in that browser), a clearly labelled example result in the empty Your latest results and My results, and a "what happens next" line after locking numbers. English and Thai.
* No database change.

= 0.0.42 =
* Prediction games on the Singapore 4D Games page (/lottery/game/sg_4d/play), for signed-in members. Six tabs: Call the next draw, Digit Forecast, Bot Lab, League, My calls, and Practice (the three games of 0.0.40 and 0.0.41, now under Practice; old links such as ?g=spot still open the right game). Points and badges only: no money, no prizes, nothing staked, and every result shows the chance baseline.
* Call the next draw: lock five different 4-digit numbers before the cut-off. After the official result is stored, each number scores 100 / 50 / 25 / 10 / 5 points for 1st / 2nd / 3rd / Starter / Consolation. The result is shown next to two house bots that locked before the draw too: the Random Bot (five random numbers) and the Data Bot (the five most drawn numbers of the last 300 draws).
* Digit Forecast: one to four quick calls on the next 1st prize (last digit odd or even, digit total big or small, first digit high or low, one exact digit). Points come from each call's exact odds (2 for a coin flip, 10 for an exact digit), so a call is worth about 1 point on average by luck. No penalty for a wrong call.
* Strategy Bot Lab: a member builds up to 3 bots from a plain rule (most drawn, never drawn, longest since last drawn, repeat the last draw, mirror the last draw, birthday). Each bot locks five numbers before every draw by itself and a season table ranks them against the house bots. A bot's numbers are visible only to its owner until the draw is scored.
* League and badges: weekly and season tables (a season is a calendar year). Nobody is listed until they switch it on and type a league name; only that name is shown. Six badges, worked out from stored results (for example, beating the Random Bot three draws in a row).
* Rules enforced on the server: calls lock before the cut-off (Settings > Lottery > Lottery results > Games cut-off, 18:00 Singapore time by default; Singapore Pools stops sales at 18:00 and draws at 18:30 on Wednesday, Saturday and Sunday), one call per member per game per draw, never edited, refused for any draw whose result is already stored, and scored only from official (verified) draws. New settings: Games cut-off, Bots per member.
* The daily job (src/lib/daily.ts) scores calls and bots and locks the bots for the next draw (src/lib/lottery/gamesJob.ts), after the results update. Rules are pure and tested in src/lib/lottery/predict.ts; storage in src/lib/lottery/gamesStore.ts (database tests). Toggle-Slide Button gained an optional onChange.
* MIGRATION 0015_games_predict adds game_entries, game_bots, game_bot_entries and game_profiles. Run it on the live database BEFORE pushing this release (bash .patch-backups/migrate-live.sh).

= 0.0.41 =
* Lottery Games page: each game has its own tab (Replay my list, Spot the real draw, Birthday finder) in a second tab row under Results, Picks and Games, like the Picks page's game row. The address keeps the tab (/lottery/game/sg_4d/play?g=replay, ?g=spot, ?g=birthday), so a tab can be linked and the back button returns to it; a missing or unknown name opens Replay my list. Only the open game loads: Spot the real draw deals cards only on its own tab. Sign-in returns to the same tab.
* gameTabFrom and GAME_TABS in src/lib/lottery/play.ts (tested). Replay my list's empty text now points to the Birthday finder tab (English and Thai). No migration.

= 0.0.40 =
* Lottery Games page for Singapore 4D at /lottery/game/sg_4d/play, with a new "Games" tab next to Results and Picks. Three games, all built on the stored draws, all "for fun, not a prediction", each result next to its chance baseline. Scores and badges only: no tokens, nothing staked.
* Replay my list: every number in My numbers (the same list as the 4D number search) checked against the draws of the chosen years in one query. One row per number: prizes per tier, total, last draw it came up (link opens that draw with the number marked), and what chance alone gives per number. Route /api/lottery/4d-replay.
* Spot the real draw: four cards, one a real past draw, three random. Top three prizes large, starter and consolation small. Fake cards copy the real draw's shape (same number of starter and consolation prizes) and never repeat a number; a draw missing a top-three prize is never used. Session score shown against the 25% chance baseline. Route /api/lottery/4d-spot (server-side random, node:crypto).
* Birthday finder: day and month become DDMM and MMDD (29 Feb allowed, impossible dates refused), each checked with the existing 4D number search: count per tier, newest five prizes, chance line, and "Add to My numbers".
* Settings: Members only > "Lottery games for members only" (members.games, ON by default: visitors see "Sign in to use this", and both game routes answer 401). Lottery results > "Replay my list limit" (lottery.gamesReplayMax, default 30, 1 to 30). English and Thai text for the page and both settings.
* Games are switched on per game by PLAY_GAMES in countries.ts (sg_4d only for now; Magnum 4D works by adding its code).
* Shared code: FourDResultBox has pickable (off on the Games page, so numbers do not try to fill a search box) and compact; FourDSearch exports PickCell, fill, nf, pad, storeKeyFor and isFourDigits for reuse. Game logic is pure and tested in src/lib/lottery/play.ts (20 tests). No migration.

= 0.0.39 =
* Fix: for a Publisher or Editor, Settings opened the Security page (outside Settings), so their Website tabs could not be reached from the menu. Settings now opens a member's first tab inside Settings (Publisher and Editor: Website > Pages; Analyst: Audit log).
* Fix: a top-row Settings tab (General, Markets, Lottery, Website) now links to its first tab inside Settings, so an Analyst's General tab no longer leaves Settings.
* Settings > Users > Team members: Delete button per team member (Owner only), with a confirm box like Media. Refused for yourself, the last active Owner, customer accounts, and members whose name is on pages or menu items (suspend them instead). Audited as user_delete; their audit entries stay. The table's last column is now Actions (Sign out, Delete). No migration.

= 0.0.38 =
* Settings gets a fourth top tab, Website: Pages, Blog, Sections, Media, Menus and Builder settings (the old "Pages" settings section, renamed; same settings and values). Ticker moved to Settings > General, next to Site. The admin top menu is now Overview and Settings.
* Old addresses redirect, sub-pages too (/admin/pages/new -> /admin/settings/pages/new); the full-screen editor stays at /admin/editor/<id> and its Back link opens the new pages. No migration.
* Removed the unused message admin.users.title.

= 0.0.37 =
* Settings > Users has its own tabs: Team members, Add team member, Customer login, Members only. Customer login and Members only moved out of the General row; the add form is its own tab (/admin/settings/users?view=add) and a failed add returns to it with its message. No migration.

= 0.0.36 =
* BEFORE PUSHING: run npm install (new dependency @puckeditor/core 0.24.2, MIT), then the migrations on the live database (bash .patch-backups/migrate-live.sh). Migrations 0008 to 0014 (site builder, menus, my_numbers, favorites and dashboard_layouts, blog columns, media, scheduled publishing) only add tables, columns and an index, so the 0.0.35 code keeps working; migrating first is safe. Without them the new pages fail on live.
* AFTER PUSHING, to switch customer sign-in on (owner, Hostinger > Node.js > Environment variables): TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SITE_URL (see .env.example), then the switches in Settings > General > Customer login. SITE_URL is also used for the feed, the sitemap and link previews.
* Site builder, phase B1: Admin > Pages lists every page with its address, status (Draft, Published, Published and changed since), languages, last edit and who is editing it. New page: title and an address that fills itself from the title; addresses the app uses (markets, library, lottery, login, account, admin and others) are refused.
* Editor at /admin/editor/<id>: drag and drop with Puck, restyled with the theme tokens. Widgets: Section, Columns (2 to 4, "Stack on phones" Toggle-Slide), Heading, Text, Image (https:// or /path, description required), Button. Desktop, tablet and phone preview widths. Search title, description and "Show in search engines" per page. The editor loads nothing from outside (Puck's no-external styles, theme font).
* One draft per language (English and Thai); a Thai version starts as a copy of the English one. Save draft, Preview (draft, team only), Publish with checks: an image without address or description and a button without text or link stop publishing; words the project does not use (guaranteed, bet, gamble and others) need a confirmation. Every publish is a version; earlier versions can be restored as the draft.
* One editor at a time: the page is locked while its editor is open; others open it read-only.
* Public page at predictoq.com/<address>, rendered on the server: visitors get no editor code (same page weight as Markets). A Thai visitor sees the English page while no Thai version is published.
* Permissions: pages.view, pages.edit, pages.publish. Owner, Admin and Publisher edit and publish; Editor edits drafts. Admin menu item "Pages".
* Settings > General > Pages: "Versions kept per page" (default 50, 5 to 500) and "Editing lock" (default 3 minutes, 1 to 30).
* Audit log: page_create, page_save, page_publish (with confirmed wording), page_restore.
* All new admin texts are in messages/en.json (th.json holds the same English until the translation pass; the Languages page lists them as same as English). New test adminKeys.test.ts fails when a tr() text is missing from en.json, which used to show only as a MISSING_MESSAGE console error.
* New: src/lib/builder/ (widgets, page checks and status, addresses, database), src/app/admin/(panel)/pages/, src/app/admin/editor/, src/app/(site)/[slug]/. Tests for addresses, page checks, wording, status, lock and permissions.

* Site builder, phase B2 (basic widgets): Divider, Spacer, Tabs (arrow keys move between tabs), Accordion, Icon list, Callout (information, good news, caution, important; marked with a sign, not color alone), Table (one row per line, cells split by |), Card grid, Gallery (description required for every image), Video (YouTube through youtube-nocookie.com, or Vimeo; any other address is refused), Counter (with an optional source link), Progress bar (percent shown as text), Quote, Links. List settings (tabs, cards, images, links) are checked item by item, links included.
* Text widget formatting: **bold**, *italic*, [label](/path) and lines starting with "- " for a list. It is turned into page elements directly, never into HTML, so text cannot inject markup; unsafe links stay plain text.
* Tests now also run .test.tsx files (vitest.config.ts).
* Site builder, phase B3 (menus, header, footer, Show to): new Admin > Menus (permission menus.edit: Owner, Admin, Publisher). Main menu (side menu; the phone tab bar shows the first four items, then Account or Sign in) and footer menu (a row of links above the disclaimer): English and Thai labels, link (/path, #anchor or https only), phone icon, Show to, up and down, delete; at most 12 items each. Until the main menu has items the built-in menu shows ("Start from the built-in menu" copies it). Lottery links hide while the Lottery pages are off. Settings > Site > "Main menu shows to" still decides whether visitors see the menu at all.
* Header and footer areas: site-wide strips built in the page editor (Admin > Menus > Edit the header area / footer area), shown on every public page above and below the content; the disclaimer always stays. Reserved addresses site-header and site-footer are never public pages.
* "Show to" on every widget and menu item: Everyone, Visitors only, Signed-in only, Team only. The server leaves hidden items out of the page (nothing in the HTML); the editor shows them with a badge. Team members count as signed in.
* Database: migration drizzle/0009_menus_and_page_kinds.sql adds the table menu_items and the column pages.kind (default "page"). Additive.
* Customer sign-in, phase A2: Telegram (official login widget; the signature is checked with the bot token, logins older than one day are refused) and Google (authorization code flow with PKCE, state and nonce; the code is exchanged with Google server to server; issuer, audience, expiry and nonce are checked). No library, no password, no email stored. First sign-in goes to "Create your account": Toggle-Slides "I am 18 years old or older" and "I accept the Terms and the Disclaimer", stored in consents with the version from Settings > Customer login > "Terms version". One account per Telegram or Google account (unique key). Suspended accounts and team accounts cannot sign in this way.
* To switch them on (owner): set TELEGRAM_BOT_USERNAME, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SITE_URL in the Hostinger environment (see .env.example), set the site domain for the bot with @BotFather (/setdomain), add <SITE_URL>/auth/google/callback as an authorized redirect URI in Google Cloud, then turn on Telegram login and Google login in Settings > General > Customer login. Until then the login page shows "On, needs setup" or "Not connected yet". The Telegram button only works on the domain set with BotFather, not on localhost.
* Sign-in problems now show a message on the login page (not available, could not be checked, suspended, team account, too many tries, timed out).
* Members only, phase A3: Settings > General > Members only has two Toggle-Slides, "Pick lists for members only" and "Number search for members only" (both off). When on, visitors see "Sign in to use this" with a Sign in button that comes back to the same page, and the search API answers 401 to visitors too, so the switch cannot be bypassed.
* My numbers follow the account: signed-in people keep their saved numbers (4D, Gold, TOTO and other number boxes) in their account, so the list is the same on every device. On the first sign-in the list in that browser is copied to the account and removed from the browser. Visitors keep the list in the browser as before. One shared hook (useMyNumbers) replaces the three copies of the load and save code.
* Database: migration drizzle/0010_my_numbers.sql adds the table my_numbers (user, list, numbers). Additive.
* Site builder, phase B5: new widget group "Market and lottery data" with Market table (all markets or one group, 1 to 30 rows, optional title), Latest lottery result (any game, with links to the game pages) and Number frequency (TOTO and Magnum Life). They use the same components and data as the market and lottery pages, with the source line and the "for fun" disclaimer. Lottery boxes follow the lottery and game switches: a game that is off shows nothing to visitors. In the editor they show a placeholder; the numbers show on the published page and in Preview. Saved game and market choices are checked before saving.
* My Dashboard, phase A4 (/dashboard, signed-in people): widgets My stars (starred markets and lottery games with the latest draw), My numbers (saved numbers from the account), Market overview and Data health (newest data from each source behind your markets and how many days old it is). "Customize" shows or hides each widget with a Toggle-Slide and moves it up or down; "Reset my dashboard" goes back to the standard layout and keeps the stars. Saved on the server, the same on every device.
* Stars: a star on every market row (Markets, My Dashboard) and on each lottery game page adds it to My Dashboard. Visitors get a "sign in to follow" link that comes back to the page. Settings > General > My Dashboard: "My Dashboard" on or off (off hides the dashboard and the stars, saved data is kept) and "Most stars per person" (default 50). The built-in menu shows "My Dashboard" to signed-in people; "Copy the built-in menu" in Admin > Menus now adds it too (members only), and menus have a new Dashboard icon. The Account page links to it.
* Database: migration drizzle/0011_favorites_and_dashboard.sql adds the tables favorites and dashboard_layouts. Additive.
* Blog, phase B4: Admin > Blog lists blog posts (same list, editor, versions and publishing as Pages). New post opens the builder; a post has an optional category in the page settings on the right. Posts show at /blog/<address> with the title, category and date; /blog lists published posts newest first with category tabs and pages of posts (Settings > General > Pages > "Blog posts per page", default 10). RSS feed at /blog/rss.xml (newest 20). New /sitemap.xml (app pages that are on, plus every published page and post that may be indexed) and /robots.txt (keeps /admin, /api, /auth, /login, /account and /dashboard out). The feed and sitemap use SITE_URL when set.
* Database: migration drizzle/0012_blog.sql adds pages.category, pages.excerpt and pages.first_published_at, and fills first_published_at for pages already published. Additive.
* Fix: the page editor could load a font from cdn.puck.run when it was opened from another admin page (Puck checks for its own CSS too early). The site CSS now carries the flag Puck looks for, so no outside request is made.
* Fix: the header/footer area editor showed a MISSING_MESSAGE error for its "Menus" back link (the text was filed under the wrong key). The text check now also covers the editor's own texts and the blog fields, so this cannot slip through again.
* Site builder, phase B6:
  - Media (Admin > Media): upload PNG, JPEG or SVG pictures (checked by their content; SVG with scripts or outside links refused; size limit in Settings > General > Pages, default 1024 KB), with a description for screen readers. Each picture gets an address /media/<number> to paste into an Image or Gallery widget, with a Copy address button. Deleting asks first and lists the pages that use the picture. Pictures are kept in the database, so backups include them. Server actions now accept uploads up to 3 MB (next.config.mjs).
  - Saved sections (Admin > Sections): a group of widgets made once and shown on many pages with the new Saved section widget (Layout group). Publishing a section updates every page that shows it. A section cannot hold another section. New page and New post can start from a section, so sections also work as templates.
  - Recycle bin: Delete on a page, post or section moves it to the Recycle bin tab (off the site at once); Restore brings it back with every version; "Delete for good" asks first. Items older than Settings > General > Pages > "Recycle bin keeps" (default 30 days) are removed when a list is opened, and logged in the audit log. Permission: Publisher and up.
* Database: migration drizzle/0013_media.sql adds the table media. Additive.
* Fix: the logo and icon upload form on Settings > Theme set encType on a form with a server action, which React overrides and warns about in the browser console. Removed (uploads work the same).
* Site builder, phase B7:
  - Scheduled publishing: in the Publish window, "Or publish later, at (your local time)" and Schedule. The draft as saved then goes live at that time (stored in UTC); saving other changes cancels the schedule, and "Cancel the schedule" shows in the editor bar. Due pages are published by the public site itself (checked at most once a minute, no extra cron job needed), or by /api/cron/publish with the same x-cron-token as the daily job. A due draft is published only if it is still the scheduled draft and passes the same checks as Publish; otherwise the schedule is dropped and the audit log says why.
  - Search and sharing: every page and post has a canonical link, link-preview details (og: and twitter:, article date for posts) and an optional "Share image for link previews" in the page settings (/media/... or https://). Pages with more than one published language list their language versions (hreflang); /<page>?lang=th shows the Thai version when Thai is on. Addresses use SITE_URL when set.
  - Language: the content of a page or post is marked with the language of the version shown (an English fallback is marked English), and a saved section inside a page uses the page's language. The RSS feed states its language.
* Database: migration drizzle/0014_scheduled_publish.sql adds four columns and an index to page_drafts. Additive.
* Final checks (all phases): the blog list, feed and sitemap count a page as published once its English version is; saved numbers are not sent back to the account right after loading them.
* Gate C, range forecast test (research only, no page and no alerts): `npm run range-report` (live: bash .patch-backups/range-report-live.sh) tests whether bands for the next 1, 5 and 20 trading days of WTI, Henry Hub and corn spot prices hold their stated 50% and 80% chance on unseen days. Three methods (EWMA volatility, 20-day volatility, scaled history) against plain history; the method is chosen on the older 5 of the last 10 years and judged on the newer 5. The rules were fixed before the run in claude/predictor-gate-c.md and the script takes no options. Writes .patch-backups/range-report-DATE.md and .csv and an optional Telegram summary. Read-only.

= 0.0.35 =
* BEFORE PUSHING: run the migration on the live database first (bash .patch-backups/migrate-live.sh). Migration drizzle/0007_customer_accounts.sql adds the tables user_identities and consents and makes users.email optional (its unique key stays). The 0.0.34 code works with it, so migrating first is safe. Without it a customer sign-in on live fails.
* Main menu (side menu and phone tab bar) shows to signed-in people only. New setting Settings > General > Site > "Main menu shows to": Everyone / Signed-in only (default Signed-in only). Visitors see the top bar with "Sign in" and the page they opened. Hiding the menu does not lock any page.
* Customer accounts: own sign-in cookie pq_member (signed with its own key, carries the session version). New page /account with Sign out and Sign out all devices. A team member signed in to /admin counts as signed in on the public site, and the top bar shows their name.
* Sign-in page: already signed in goes straight on; "next" address kept (only paths on this site). Test sign-in form for localhost only, never in a production build (checked on the server), until Telegram and Google sign-in exist (Phase A2).
* New setting Settings > General > Customer login > "Customer sign-in lasts" (customer.sessionDays, default 30 days, 1 to 365).
* Users without an email show as member:<id> on the Users page and in the audit log (one helper, auditName). Team members still show by email.
* New: src/lib/auth/member.ts (getCurrentMember, requireMember, startMemberSession), src/lib/auth/memberRules.ts (pure rules, tested), src/app/(site)/account/. English and Thai texts (Thai is a draft).

= 0.0.34 =
* Phones: links and buttons reach the 44px tap size (logo, Admin and Account in the top bar, lottery breadcrumbs, "Team sign-in", "Source:" links, clickable prize numbers). The source "i" icon keeps its small circle and gets an invisible 44px tap area (it was stretched into a pill before).
* Tables that scroll sideways show a thin scroll bar, so it is clear there is more to the right (all tables; Chrome, Edge, Safari and Firefox).
* Markets on phones: the date shows under each value and the source icon sits next to the market name, so no column is cut off; Trend, Updated and Source columns show on wider screens.
* Data Library fits a desktop window: Time zone shows under Schedule and Collected under Latest data (7 columns to 5), and long licence links wrap.
* Malaysia dashboard: Magnum Powerball shows "no longer drawn" with its last draw date, like the game page. One list of ended games (ENDED_GAMES in src/lib/lottery/countries.ts) replaces the separate checks.
* Long message keys on Admin > Languages wrap on phones.
* New CSS helpers: .navline, .srcrow, .wrapany, .phoneonly, .deskonly. No database change.

= 0.0.33 =
* BEFORE PUSHING: run the migration on the live database first (bash .patch-backups/migrate-live.sh). New column users.session_version (drizzle/0006_session_version.sql). Without it the live admin cannot read users and nobody can sign in. The old code works with the new column, so migrating first is safe.
* Team sign-in: "Keep me signed in on this device" Toggle-Slide. When on, the sign-in lasts the remember days (Settings > General > Team sign-in > "Keep me signed in for", default 30, 1 to 90) instead of the admin session length. The choice carries through the two-step code page. The audit log notes kept sign-ins ("kept signed in, 30 days").
* Setting "Allow \"Keep me signed in\"" (default on). Off hides the switch and ends sign-ins that were kept; lowering the days also shortens kept sign-ins.
* "Sign out all devices" on Admin > Profile ends every session of yours on every device (this one included). Owners get a "Sign out" button per member in Settings > Users (Sessions column). Audited (logout_all, sessions_ended).
* Sessions also end when a member is suspended or their two-step is reset (Users page and scripts/reset-two-step.ts), and when scripts/create-owner.ts or scripts/test-user.ts sets a new password.
* Existing sign-ins keep working after the upgrade (cookies from before count as version 0).
* New: src/lib/auth/sessionLength.ts (rules, tested), sessionVersion.ts (endAllSessions). English and Thai texts (Thai is a draft).

= 0.0.32 =
* Thai archive labels on the public site (only while Admin > Lottery data > Third-party archive is switched on): the Thai game page shows "N official + M archive" next to the draw count, archive draws carry an Archive badge in the draw history, the dashboard and the result box, and the Thai number search marks archive draws in the date column.
* The Official data box credits the archive with its source and licence links (huayreview.net, CC BY 4.0, as the licence requires) on the game page, the Thailand dashboard and the lottery index. "All checked" now counts official draws only.
* New: ARCHIVE_SOURCES in src/lib/lottery/countries.ts, getArchiveCount() in read.ts (0 while the switch is off). Thai texts are a draft.
* Settings page in three tabs, General, Markets and Lottery, with each group as a panel inside its tab. Save and "Reset this tab" act on the whole tab; Lottery games list every country at once; old ?tab=<group> links open the right tab. Setting keys unchanged, no migration. Missing unit words px and KB added.
* Settings: "choice" settings (Make pick lists, heading weights) are now a dropdown instead of a text box; word options are translated (Off, Daily, Weekly / ปิด, รายวัน, รายสัปดาห์) and the default lines show the same labels; text settings no longer open a number keypad on phones.
* Tables on phones: words are no longer split inside a cell ("Sing apor e" is now "Singapore"); long cells still wrap between words and the table scrolls sideways. Dates in Admin > Lottery data (stored range, verification gaps) and Users (last sign-in) stay on one line.

= 0.0.31 =
* Automatic Thailand (GLO) draws: the daily job now fetches new Thai Government Lottery draws, following GLO's own list of draw dates (holiday moves included). One line in the daily note; manual run with `npm run update-thailand`.
* Scanner: the EIA spot price release lag (WTI and Henry Hub) is now 7 days, because EIA posts spot prices weekly. A test keeps it from going back.
* Automatic Singapore draws: the daily job now fetches new Singapore Pools TOTO and 4D draws from the official result pages, by draw number. Two lines in the daily note; manual run with `npm run update-singapore`.
* Research-only EIA futures series are no longer listed in the Data Library, Markets page or ticker (their licence says not shown to users).
* Layout: Markets tabs wrap instead of being cut off, touch targets reach 44px on phones, long table cells wrap, admin sign-in card no longer touches the screen edges.
* mgold and 4D Jackpot Gold are now two separate games (own pages, tabs, switches and draw history). They read the stored Magnum 4D draws that include the gold results.
* New number search for both gold games: 6 digit boxes (plus the golden number 00 to 19 for 4D Jackpot Gold), a period picker and a My numbers list. It lists every past draw where the ticket would have won, at its highest prize, with the matched digits highlighted, and shows the chance-alone figure.
* mgold prizes: 1st all 6 digits, 2nd first or last 5, 3rd first or last 4, 4th first or last 3, 5th first, middle or last 2. 4D Jackpot Gold: Jackpot 1 (6 digits + golden number), Jackpot 2 (5 digits + golden number), 3rd to 7th as on Magnum's Full results page. One shared rule in src/lib/lottery/goldSearch.ts, tested against a count of all 1,000,000 tickets. New API route /api/lottery/gold-search.
* Fix: the prize table showed two columns both called "Prize". The money column is now "Prize amount".
* Thai texts for the gold search are a draft for the final translation pass.
* Third-party archive switch: Admin > Lottery data has a new "Third-party archive" panel with a Toggle-Slide for the Thai Government Lottery. The huayreview.net archive (CC BY 4.0) stays stored apart from the official GLO draws and is never changed; when the switch is on, its draws are added to the Thai pages, search and statistics. Off by default; each change is audited. One shared rule (countedStatuses in src/lib/lottery/countries.ts) used by every draw query in read.ts. Do not switch it on before the public archive labels and CC BY credit are added (next phase).
* Fix: TOTO pick history read every stored draw whatever its status; it now follows the same rule. Locked pick lists are scored against official results only.
* Draw status values ("verified", "third_party") now come from one constant (DRAW_STATUS) instead of loose strings.

= 0.0.30 =
* Malaysia (Magnum 4D, Magnum Life, Magnum Powerball) lottery pages and data pipeline.
* Per-game lottery on/off switch: Admin > Settings > Lottery games, with country tabs and emoji flags. Needs `npm run migrate`.
* Scrolling ticker with admin-editable tips and updates (Admin > Ticker). New table ticker_notes (migration 0005_ticker_notes). Built-in tips show until the first note is added.
* Admin > Languages page with a red dot in the admin menu when Thai text is missing or broken.
* Admin area translated (English and Thai): all pages, menu, login and security. New helper tr() with admin.* message keys. Thai is a draft for review at the end of the project.
* Admin header: language switch, user icon and role button linking to the new Admin > Profile page. Email removed from the header.
* Fix: TOTO prize groups showed raw keys (Group 1 to Group 7). They now use the app.lottery.prizeGroup text.
* Fix: tr() showed English for texts with placeholders such as {label}. It now fills them correctly.
* Fix: `npm run migrate` read only .env, so it could migrate a different database from the app. It now reads .env.local first, like Next.js.
* Lottery data page: game names use the same translated names as the public site.

= 0.0.29 =
* EIA spot days with no published price (Columbus Day, Veterans Day, one-off gaps) are listed per series and no longer raise gap warnings.
* .gitignore blocks database dumps and exports from GitHub.

= 0.0.28 =
* Lottery verification: per-game report (prize counts, digit lengths, draw-number holes, date order, unusual gaps, draws to check by hand) on Admin > Lottery data and `npm run verify-lottery`. Only verified draws count in pages and statistics.
* Thailand: draws before 1 Sep 2015 (no front-3 prize, 4 back-3 numbers) are accepted. A file can be imported as a third-party archive (huayreview.net, CC BY 4.0): saved apart from official GLO draws, with its own count, export and verification, and not shown on the site.
* Layout fixes: Admin > Lottery data import form tidied (labels above fields, one control height); Thailand result card now fills its column, so Third prize numbers are no longer cut off, and prize groups stack on phones.
* Malaysia: Magnum 4D, Magnum Life and Magnum Powerball are read from the operator's published results (three new games). `npm run update-magnum` fetches the latest draws; the daily job fetches the last 30 days when lottery update is on, and a failed fetch never stops the run.
* Holiday calendar: US energy market holidays now come from rules (2022 to 2035) in src/lib/holidays.ts instead of a fixed list.
* Data Library: every series links to its own official source page.
* Test safety: tests stop unless the database name contains "test" and the host is local, so a test run can never empty the live database.
* Local development uses its own database (predictor_dev, set in the git-ignored .env.local), separate from the test database that the tests empty.

= 0.0.27 =
* Admin > Lottery data: import a vendor CSV (check first, then save), download stored draws as CSV, blank templates for TOTO, 4D and Thailand.
* Vendor templates and checker for Sports Toto Malaysia (not stored yet).
* Daily health note now reports how current the lottery data is (latest draw per game, overdue and missing draw numbers).

= 0.0.26 =
* TOTO and Thailand result pages now use the 4D card layout, with clickable numbers and a number search (TOTO 1 to 6 numbers, Thailand 2, 3 or 6 digits).
* Navigation cleanup: the top bar no longer repeats the side menu.
* Placeholder logo and icon ready to upload on /admin/theme.

= 0.0.25 =
* 4D chance note also gives the chance per draw in percent and "about once every N draws".
* Admin > Theme: Logo and Icon keep a collapsed "Earlier versions" list with "Use this version".
* Primary button hover color follows the saved primary color until it is set by hand.
* Add and Clear on the 4D search use the common button height.

= 0.0.24 =
* Style Guide moved into Admin > Theme (live Dark/Light preview); /style-guide now redirects there.
* Official data box on each lottery game page now shows the date range stored and about how many years it covers.
* 4D number search: a note under each result explains how the "by chance, about N" figure is worked out (prize numbers drawn ÷ 10,000).
* Theme: new "States" colors, Hover and Pressed, used by buttons and the clickable prize numbers; clicking a prize number on the 4D page fills the search boxes.
* Theme: 11 more editable colors per mode (secondary, up, down, warning, info, surfaces, border, text) with reset buttons and a readability check that blocks unreadable saves.
* The Lottery menu and pages are visible to signed-in team members as a preview even while the module is off; visitors see them only when Settings > Modules > Lottery pages is on
* Settings page: each group (Site, Modules, Alerts and accuracy, Team sign-in, Languages, Customer login) is now its own tab; Save and Reset apply to the open tab and you come back to it afterwards
* An Admin link now shows in the top bar of the public pages for a signed-in team member, to get back to the admin area
* Two-step sign-in is now optional and off by default (Settings > Team sign-in); a signed-in admin can turn their own two-step off with the account password, so a lost phone no longer locks anyone out
* Two-step sign-in now applies on the live site only; npm run dev and tests skip it, so local sign-in needs only the password
* New Lottery pages: a home page with Singapore and Thailand (Malaysia marked as coming later) and a dashboard for each country showing the 5 latest draws, the chance of winning, and an accuracy section that stays empty until locked lists have been scored
* New setting Modules > Lottery pages, off by default, so nothing shows publicly until it is switched on; the Lottery link appears in the menus only while it is on
* English and Thai texts for the lottery pages (Thai is a draft, needs a native review)
* Lottery pages rebuilt to match the mock: home cards with latest result, country dashboard (accuracy tiles and meter, recent draws with our list and ticks, tips from the record), TOTO/4D/Thai game page (Toggle-Slide for the additional number, number frequency grid), and a picks page; all colors come from theme tokens, empty states are honest until picks exist
* Data-only pick lists for Singapore TOTO (npm run make-picks): three lists per upcoming draw, built from how often each number was drawn, its gap and its next-draw repeats, locked before the draw and scored afterwards so the accuracy rating fills in with real results
* New Settings tab Lottery picks: make pick lists off, daily or weekly (daily for now), how many upcoming draws and how many lists per draw; the daily job locks new lists and scores earlier ones, and adds a line to the daily note
* Singapore 4D full history from Draw No. 1 (31 May 1986) with starter and consolation prizes; the early years show fewer starter prizes, which the import now accepts
* Lottery results are marked Official data with a link to the source page (Singapore Pools, Government Lottery Office); our pick lists are labeled as not official
* Lottery game page: the draw result is a card with the three top prizes in a row and starter and consolation numbers side by side (4D), plus a dropdown date selector with older and newer buttons to pick a draw
* Lottery game page: draw history is now a full-width 3-column card grid with one-row page numbers
* Lottery game page: the draw dropdown has a search field at the top (type a draw number or date) and lists the latest 10 draws; the older / newer buttons step through every draw
* Lottery 4D page: four-box number search under the result (type or paste 4 digits); the answer slides down with how often the number won, per prize tier, every draw it won, and the chance note; a second box shows the same four digits in any other order that won

= 0.0.23 =
* Lottery data store (Plan 4, not public yet): new tables for lottery games, draws, results and locked pick lists (migration 0004)
* Checks every draw before it is stored: Singapore TOTO, Singapore 4D and Thailand GLO; a bad draw is rejected and a stored draw is never overwritten
* New npm run import-lottery (use -- --dry to check the files without touching the database); imports 313 TOTO, 470 4D and 245 Thailand draws collected from official sources

= 0.0.22 =
* The version number now shows in small text under the logo, on the public pages and in the admin header (read from package.json)

= 0.0.21 =
* Settings: new "History window" (Alerts and accuracy, default 15 years). The scan report now reads the saved Settings (unseen test years, history window, accuracy range, minimum cases) as its defaults; command-line options such as --test-years and --windows still override them

= 0.0.20 =
* Fix test type error that broke the Hostinger build

= 0.0.19 =
* Alert range: new setting Alerts and accuracy > "Maximum accuracy" (default 100, no limit). An alert fires only when past accuracy is between the minimum and the maximum; saving is refused if the maximum is below the minimum. The scanner honours it (scan-report --min 85 --max 95)
* Settings page: the minimum and maximum accuracy now show as one row, "Accuracy range: From [ ] % to [ ] %", with the factory and admin defaults shown as a range
* Scanner v2 test (research only, nothing public changes): EIA futures history (WTI crude and natural gas, contracts 1 and 2) imported into private series; roll-adjusted front-month index; new inputs basis, calendar spread, 4-week positioning change, storage surprise; volatility-scaled targets
* New scripts: npm run backfill-futures, npm run check-futures; scan-report gains --futures, --features extended, --targets vol; helpers bash .patch-backups/backfill-futures-live.sh and run-scan-futures.sh
* Finding: EIA stopped publishing futures prices after 2024-04-05 and lists no natural gas futures page, so there is no storable live futures feed. History is for private tests only and is never shown in the Data Library or the daily run
* No database migration (new series and source rows are created by the import script)

= 0.0.18 =
* Two-step sign-in for the team: after the password, a 6-digit code from an authenticator app (RFC 6238, no outside library). New page /admin/security to set it up (setup key plus link), turn it off, and make new recovery codes
* 8 recovery codes per person, shown once, stored only as hashes; each works once. The secret is stored encrypted with a key made from SESSION_SECRET. A code cannot be used twice, and 5 wrong tries lock the check for 15 minutes
* New setting Team sign-in > "Require two-step sign-in" (on by default): team members without it are sent to set it up before the admin area opens. Members who set it up always give a code
* Users page shows Two-step on or off, and an Owner can reset it for a locked-out member (audit log entry). Last resort: TARGET_EMAIL=you@example.com npm run reset-two-step
* Thai wording review: chance baseline, Inventory, Positioning, maintenance title and the research-status sentence
* Test helper: bash .patch-backups/test-user.sh create | remove makes a throwaway editor account for live role, suspend and last-Owner tests
* New columns on users: totp_secret, totp_enabled, totp_last_step, recovery_hashes. Run: npx drizzle-kit generate --name two_step, then bash .patch-backups/migrate-live.sh BEFORE pushing, or nobody can sign in

= 0.0.17 =
* Thai text for the public pages: language switch EN / ไทย in the top bar (cookie), full Thai file with English fallback, Thai on or off in Settings (draft translation, needs a native review)
* Admin Theme page (/admin/theme): app name, primary color with a contrast check (refused if hard to read), default color mode, logo and icon upload with roll-back to older versions
* Uploads are checked by content: PNG size in pixels, SVG refused if it has scripts or outside links; stored in the database (table brand_assets) and served from /brand/logo and /brand/icon
* New table: brand_assets. Run: npx drizzle-kit generate --name brand_assets, then bash .patch-backups/migrate-live.sh
* Settings now support text and choice values; tests for locale, theme contrast and image checks

= 0.0.16 =
* Admin on phones: top bar wraps instead of squeezing, audit log times and details stay on one line

= 0.0.15 =
* Source popover opens centered so it is never clipped by a table; market names keep a readable width on phones

= 0.0.14 =
* Web polish after a browser check: one disclaimer per page, short ticker labels, sparkline color follows the move shown, CFTC positions show the change in contracts instead of a percent, dates and library columns no longer wrap

= 0.0.13 =
* Fix scan-report selection type

= 0.0.12 =
* Plan 3a web app: dark Binance-style theme tokens (src/styles/tokens.css, light theme defined), app shell with top bar, ticker strip, sidebar and mobile bottom tab bar, Toggle-Slide Button, Style Guide page (/style-guide)
* Public pages: Home, Markets (tabs, change with arrow and sign, sparklines, Source icon popover), Data Library (/library), customer sign-in page (providers listed, not connected yet)
* Team admin (/admin): sign-in with email and password (scrypt hash, signed cookie, 5 tries per 15 minutes), roles and permission checks on the server, Users (add, change role, suspend, always one active Owner), Settings (Toggle-Slides, ranges, factory and admin defaults, reset), Audit log, Overview
* New tables: users, settings, audit_log. Run: npx drizzle-kit generate --name web_shell_auth, then bash .patch-backups/migrate-live.sh
* Needs SESSION_SECRET (32+ characters) in .env and in the Hostinger environment. Create the Owner: bash .patch-backups/create-owner.sh
* Tests: roles, session, password, rate limit, market formatting, settings ranges, tokens-only check

= 0.0.11 =
* Scanner diagnostic options: --test-years (up to 40), --selection split (pick the target and hold on the older half of the similar days, report the newer half), --windows and --markets; report files get a suffix such as -ty20-split
* Faster similar-day search (quickselect, same answers)
* Run: bash .patch-backups/scan-report-live.sh --test-years 20 --selection split --windows 10,15 --markets WTI,HENRY_HUB

= 0.0.10 =
* Plan 2 scanner and backtester (src/scanner/, pure functions, no database or web code): similar-day matching on price momentum, inventory or storage versus the same week in past years, and CFTC positioning versus its range
* Every number is used only after its release lag (EIA crude stocks 5 days, gas storage 6, CFTC 3, others 1); entry is the next trading day; the lags are defaults to check against the official release calendars
* Walk-forward test on unseen days: accuracy with case count (minimum 30), 95% lower bound, base-rate guard (a claim must beat the base rate by 20 points), overlapping days count once, near misses logged
* Seasonal calendar benchmark (MRCI-style) is run beside it; a pass needs the scanner to beat it
* First honest result: npm run scan-report (or bash .patch-backups/scan-report-live.sh) writes .patch-backups/scanner-report-DATE.md and .csv and sends a short Telegram summary; history windows 5, 10, 15, 20, 30 and all years are compared
* Prices are EIA and USDA spot values used as a proxy for futures; corn has under 10 years of price history and is labeled short history
* History import can now go back up to 50 years: bash .patch-backups/backfill-live.sh 40 (each source returns as far back as it really goes)
* CFTC collector now reads every page of results (5000 rows per page, oldest first), so a long history is never cut off at the newest end; test added
* Corn cash price import is capped at 7 years (the Illinois report holds about 6)

= 0.0.9 =
* Added the USDA AMS Market News (MARS API) collector with the first corn price: Illinois Grain Bids (report 3192), Chicago mills and processors, yellow US #2, current delivery, average price in USD per bushel. This is a cash bid price, not a futures price (CME stays deferred)
* New environment variable MARS_API_KEY (key from My Market News, sent as the basic-auth username over HTTPS); API v1.2 confirmed with a real key; requests are split into 180-day windows
* Added the USDA AMS source and the series to the Data Library seed; backfill-live.sh now also asks for the MARS key; the series is not in the daily gap checks (USDA reporting holidays differ from the energy list)
* Added real saved Illinois corn rows as a test fixture
* Re-run .patch-backups/migrate-live.sh, then .patch-backups/backfill-live.sh

= 0.0.8 =
* Added two weekly EIA series: US commercial crude oil stocks excluding SPR (WCESTUS1) and Lower 48 working natural gas in storage (NW2_EPG0_SWO_R48_BCF); routes confirmed with the real key, week ending Friday
* Weekly EIA series are left out of the daily gap checks (new EIA_DAILY_SERIES list)
* Added real saved responses for both as test fixtures
* Re-run .patch-backups/migrate-live.sh (registers the two series), then .patch-backups/backfill-live.sh (10 years of history)

= 0.0.7 =
* Added the one-time history import: npm run backfill [years] (default 10) fetches EIA, USDA NASS and CFTC history and stores it with a fast chunked insert that skips rows already stored and never changes stored values
* Added bulkAddObservations to the store (with tests) and .patch-backups/backfill-live.sh to run it against the live database
* Data checks (gaps and big jumps) now only look at the last 21 days, so imported history does not flood the daily note with old holidays and real market shocks (COVID 2020, winter storm 2021); the window is the recentDays option of recordFlags
* Note: backfilled history gets today's collection time, so it is used by date (obsDate), not by "as known on" date

= 0.0.6 =
* Added the CFTC Commitments of Traders collector (legacy, futures only, no key needed): WTI crude, natural gas and corn, each as non-commercial net position and open interest (6 series); date is the Tuesday the positions describe
* Added the CFTC source and 6 series to the Data Library seed (re-run .patch-backups/migrate-live.sh on the live database)
* Daily job now always runs CFTC; confirmed market codes against real data (067651 WTI, 023651 natural gas, 002602 corn)
* Added real saved CFTC rows as test fixtures

= 0.0.5 =
* Fixed a type error in the NASS test file that stopped the Hostinger build (the mock fetch now declares its argument)
* Added .patch-backups/build-check.sh to type-check and build exactly like Hostinger before pushing

= 0.0.4 =
* Added the USDA NASS collector: weekly US corn crop condition (percent Excellent, percent Good), week ending as the date, withheld values such as (D) skipped; runs in the daily job when NASS_API_KEY is set
* Added the USDA NASS source and two series to the Data Library seed (re-run .patch-backups/migrate-live.sh on the live database)
* Fixed false "missing day" flags: added the 2026 US market holiday list for WTI and Henry Hub (confirmed: no EIA price on 2026-11-26, Thanksgiving)
* Added real saved EIA responses (37 days per series) as test fixtures, with tests that every weekday without data is a listed holiday
* First live EIA run confirmed: 10 rows added, routes and key work

= 0.0.3 =
* Daily job address: POST /api/cron/daily runs the collectors, the data checks and the Telegram health note, protected by the secret header x-cron-token (CRON_TOKEN)
* One run at a time: a second call while a run is going answers 409 busy
* Daily job and npm run daily now share one function (runDaily); a Telegram failure no longer hides the data result
* Translations are loaded as bundled files so they also work inside the website
* Fixed TypeScript 7 config (removed baseUrl) and set the Turbopack root

= 0.0.2 =
* Fix build config

= 0.0.1 =
* Predictoq is Born
* Project renamed from Predictor to Predictoq
* Added project skeleton, MySQL schema (sources, series, observations, observation revisions, collector runs, data flags) and migrations
* Added point-in-time store with revision handling and the Data Library query
* Added HTTP retries, collector runner and run log
* Added EIA collector for WTI and Henry Hub spot prices
* Added data checks for gaps, large jumps and bad source links
* Added Telegram health note in English and Thai and the daily script
* Added Next.js web shell: home page and /api/health (public status and version; database check only with the secret HEALTH_TOKEN)
* Added hosting check tool, test runner scripts and update_version.py for Predictoq
