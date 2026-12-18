# Xuevia pre-launch audit

Audit date: 2026-12-19. Scope: repository inspection, automated checks, limited
local smoke tests, and read-only checks of the public production site. No
production configuration, credentials, database records, or deployment were
changed. This is a risk-based audit, not a complete penetration test, legal
review, accessibility certification, or linguistic review.

## Executive summary and launch recommendation

**NOT READY for public launch.** The source dependency upgrade and application
fixes below are implemented locally, not deployed. Production currently
publishes the wrong canonical domain. Authentication, cross-user database
isolation, account lifecycle, legal notices, and core authenticated journeys
still need verification with appropriate test accounts and a staging database.

The original repository used Next.js 14.2.15, React 18, the App Router,
Supabase Auth/PostgreSQL and Vercel. The updated source uses Next.js 15.5.31
and retains React 18. There is no Tailwind dependency or configuration:
styling is in `app/globals.css`. Six SQL scripts provide the schema and
incremental features; their application to production is unverified.

## Local progress update — 2026-12-19

Password recovery and an operator-reviewed deletion-request link have since
been implemented locally; neither has been deployed. A mock authentication
service exercised the recovery UI and callback, but did not verify actual
Supabase email delivery, PKCE exchange or password updates. The deletion link
only opens an email: identity verification, execution, retention, backup
handling and legal exceptions still need an approved operational process.
The profile account heading was adjusted to wrap on narrow screens. In the
mock session, profile and reset pages showed no document overflow at 320,
375, 768 or 1280 CSS pixels; this is not a full accessibility review.

The launch recommendation remains **NOT READY**. No staging project details
were available for real auth, RLS or backup testing, and no deployment,
external configuration or database changes were made.

## Existing architecture and capabilities

- Public: `/`, `/dialogues`, `/login`, `/unsubscribe`, robots and sitemap.
  `/unsubscribe` and `/login` are noindex. Middleware protects other pages;
  API routes implement their own authorization.
- The protected app includes dashboard, onboarding, learning path, vocabulary,
  flashcards, four quiz modes, daily sessions, statistics, social features,
  profile, and browser-based speaking exercises. English, French and Arabic
  strings and RTL direction exist. Placement testing was not found; password
  recovery was added locally after the initial audit.
- Supabase browser clients use a publishable key; marketing administration
  uses a server-only service-role key. Existing SQL enables RLS and contains
  owner/participant policies and restricted functions. These declarations are
  not proof that the deployed database has the same policies.
- Reviews, vocabulary, quiz results, course settings and lesson progress have
  cloud sync. Dashboard XP, activity history and study time also have
  browser-local behavior; social activity is separate. Speech recognition
  is consent-gated and handled by the browser's speech service.
- Marketing capture is disabled unless explicitly enabled. No provider
  adapter, paid subscription or payment integration is implemented.

## Findings and remediation

Severity describes potential impact, not a claim that exploitation or a
production incident occurred. "Fixed locally" requires deployment and the
manual checks below.

| ID | Severity | Classification | Evidence and impact | Recommended action / status |
|---|---|---|---|---|
| SEC-01 | Critical | Launch blocker | `package.json` originally pinned Next.js 14.2.15; the npm advisory database includes [middleware authorization bypass](https://github.com/advisories/GHSA-f82v-jwr5-mffw) and other critical advisories for that version. Applicability of individual advisories depends on deployment and feature use. | **Fixed locally:** upgrade to 15.5.31 and override Next's PostCSS to 8.5.35. Production dependency audit now reports zero advisories. Deploy only after staging and authenticated regression testing; the live deployed version was not independently established. |
| OPS-01 | High | Launch blocker | Source RLS policies and migration files in `supabase/` cannot establish the state of the deployed database, grants, storage, backups, or whether users can access others' data. | Compare applied migrations, grants and policies in staging/production; run two-user positive and negative tests with real JWTs and perform a restore drill. Do not disable RLS. |
| PRIV-01 | High | Launch blocker | No Privacy Policy or Terms route/link, completed account deletion process, or defined retention and backup-deletion procedure was found. Browser speech may use an external provider. | An email deletion-request link is implemented locally, but no deletion is automated. Establish and verify the operator process and obtain legal/privacy review; publish accurate policies and verify consent and speech-provider disclosures before launch. |
| AUTH-01 | High | Launch blocker | Registration and Google OAuth exist. Password recovery was added locally, but real Supabase recovery, Site URL, redirect allowlist, email delivery and real sign-in/logout flows were not verified. | Test same-browser PKCE recovery in staging; configure Supabase Site URL and callback for the production domain; test email confirmation, OAuth, sign-out and session expiry with test accounts. |
| DATA-01 | High | Launch blocker | `scripts/seed.mjs` assigns word IDs by array position and upserts them. Reordering or inserting vocabulary can associate existing user progress with different words. | Do not reseed or reorder existing data until stable identifiers and a reviewed, backed-up migration are in place. Validate with a copy of production data, not production writes. |
| SEO-01 | High | Launch blocker | On 2026-12-19, the live homepage and dialogues canonical tags, sitemap entries and robots sitemap reference `https://xuevia.vercel.app`, not `https://www.xuevia.app`. | Set `NEXT_PUBLIC_SITE_URL=https://www.xuevia.app` for the actual Vercel Production deployment, redeploy, then inspect live HTML, sitemap and robots. The variable is embedded at build time. Confirm deployment/project and environment if already set. |
| DATA-02 | Medium | Important improvement | `lib/store.ts` previously merged cloud favorites and notes by union, so a remotely removed favorite or cleared note could reappear locally. | **Fixed locally:** cloud rows now override local values, including false and empty values; local-only entries remain available for migration. Regression test added. Real two-device sync remains untested. |
| LEARN-01 | Medium | Important improvement | Some words share visible meanings in one or more languages, and two HSK 2 character forms have different pronunciations. Quiz options could display identical answers while only one ID was accepted. | **Fixed locally:** meaning distractors remain distinct across all three selectable languages; listening distractors use distinct characters. Focused tests added. |
| DATA-03 | Medium | Important improvement | `lib/store.ts` prepends cloud quiz history to existing local history on each restore without deduplication. Repeated restores can duplicate displayed history and inflate statistics in `app/stats/page.tsx` and `app/profile/page.tsx`. | Introduce stable shared quiz event identifiers and a migration/deduplication strategy; test offline, retries and multi-device restores. Not fixed in this audit. |
| SEC-02 | Medium | Important improvement | `supabase/social.sql` permits authenticated users to insert their own quiz scores, which social activity functions consume; review activity also accepts client-supplied correctness. Server-recorded scores are not independently verified answers. | Treat scores as self-reported; before competitive or paid use, design server-validated challenges and rate limits. Do not describe the current leaderboard as tamper-proof. |
| CONTENT-01 | Medium | Important improvement | `data/words.json` has 1,363 entries, 112 character groups repeated across the dataset, and two same-level repeated character forms (`得`, `过`) with different pinyin. No empty fields were found in the six-column rows. Repetition can be intentional and is not proof of an error. | Have a qualified Chinese educator review duplicates, pinyin, tone marks, translations, examples, level mapping, sources and audio; do not silently remove entries or claim official HSK compliance. |
| PERF-01 | Medium | Important improvement | The isolated production build reports approximately 183 kB first-load JS for `/`, 220 kB for `/dialogues`, 254 kB for `/quiz`, and 102 kB shared. These are build estimates, not measured Core Web Vitals. | Profile actual transfer, hydration, INP, LCP and CLS on representative mobile networks; optimize only measured bottlenecks. No CWV threshold is verified. |
| OPS-02 | Medium | Important improvement | 159 `.next` build files are tracked by Git. Builds can change tracked artifacts and stale build output can be committed accidentally. No lint script or ESLint configuration was found. | In a separately reviewed repository-maintenance change, stop tracking build output and ignore it; add an appropriate lint configuration and CI checks. This audit used an isolated build copy and did not alter tracked build output. |
| SEO-02 | Low | Post-launch improvement | Sitemap `lastModified` is a fixed date in `app/sitemap.ts`; an unauthenticated request to a nonexistent path currently redirects to login rather than returning 404. | Maintain accurate per-page modification dates and review unknown-route handling without weakening authentication. Submit the corrected sitemap in Search Console. |
| EMAIL-01 | Medium | Conditional launch blocker | Marketing adapter and delivery are not configured. Request payload length is checked after reading the body, and production rate limiting depends on a trustworthy platform-provided IP. | Keep capture disabled until privacy, provider, delivery, webhook and rate-limit checks are complete. **Adjusted locally:** Vercel's forwarded IP is validated and non-Vercel/missing-IP requests fail closed after the Next upgrade. Test in staging on the actual Vercel deployment. |
| METRIC-01 | Low | Post-launch improvement | No dedicated product analytics, monitoring configuration, or subscription-conversion tracking was found. Existing progress and social activity are not a complete acquisition or retention funnel. | Define consent-aware, minimal first-party events for registration, onboarding, first lesson, quiz and review; derive DAU/WAU/retention with documented definitions. Avoid collecting raw speech or unnecessary personal data. |

## Changes implemented

- Upgraded Next.js and its vulnerable PostCSS dependency; adapted asynchronous
  unsubscribe search parameters for Next.js 15. Lead-capture rate limiting
  continues to fail closed without a trusted Vercel IP.
- Removed duplicate visible quiz choices and made cloud vocabulary values
  authoritative when restoring existing rows.
- Added focused regression tests and documented the Vercel IP requirement.
- Added localized same-browser PKCE recovery, a manual deletion-request link
  and a responsive profile account heading. The recovery flow has only been
  exercised against a local mock service.
- No migration was executed, no educational content was rewritten, and no
  external account or deployment was changed.

Files changed: `package.json`, `package-lock.json`,
`app/api/marketing/leads/route.ts`, `app/unsubscribe/page.tsx`,
`app/quiz/page.tsx`, `lib/quiz.ts`, `lib/quiz.test.mts`, `lib/store.ts`,
`lib/vocabulary-sync.ts`, `lib/vocabulary-sync.test.mts`, `app/login/page.tsx`,
`app/reset-password/page.tsx`, `app/auth/callback/route.ts`,
`app/profile/page.tsx`, `app/globals.css`, `lib/i18n.ts`,
`lib/auth-redirect.test.mts`, and `README.md`.
This report is `XUEVIA_PRE_LAUNCH_AUDIT.md`.

## Security and database observations

Inspected source includes Supabase user verification in middleware, safe
internal post-login paths, owner checks in core RLS policies, restricted
marketing tables/functions, bearer authentication for entitlements, and
signature verification hooks for future email webhooks. The entitlement API
returns only the requested feature and decision and uses `private, no-store`.
These observations do not replace testing deployed grants or authorization.
No storage policy was verified. No claim is made that secrets or historical
Git commits have been exhaustively scanned.

Robots rules and UI gating are not authorization. Public vocabulary is not a
protected premium-content source. Request logs, alerting, rate limits, email
templates, external provider settings and database backups require operator
review. Marketing features must remain disabled until their prerequisites are
met.

## SEO, performance and accessibility

The sitemap source includes `/` and `/dialogues` only. Metadata includes
canonical, Open Graph and Twitter data; root JSON-LD covers Organization,
WebSite and SoftwareApplication. The live sitemap and robots endpoints, OG
image and favicon returned HTTP 200, but live canonical URLs are wrong as
described in SEO-01. The local build with the intended origin produced a
valid XML sitemap with the two intended URLs and matching robots reference.
External structured-data validation and search indexing were not tested.

The production homepage and dialogues were checked at 320, 375, 768 and
1280 CSS pixels without observed horizontal document overflow; each had one
H1. One dialogue comprehension interaction returned correct feedback.
These checks do not constitute a full responsive, contrast, keyboard,
screen-reader, Arabic RTL, or authenticated-page audit. No Lighthouse,
real-user metrics, database query plans, production bundle waterfall, or
device-level Core Web Vitals were measured.

## Test results and limitations

**Tested successfully**

- `npm test`: 43 unit tests passed, including three added regression cases.
- `npx tsc --noEmit --incremental false`: passed.
- `npm run build`: passed in an isolated same-drive copy using
  `NEXT_PUBLIC_SITE_URL=https://www.xuevia.app` and no Supabase credentials.
  An earlier cross-drive junction build failed due to Windows path resolution;
  an intermediate build exposed and led to the unsubscribe compatibility fix.
- `npm audit --omit=dev`: zero reported vulnerabilities after the upgrade;
  this is a point-in-time dependency advisory check, not a security guarantee.
- Local production-build HTTP smoke checks: public pages, sitemap, robots,
  favicon, OG image and unsubscribe returned 200; invalid entitlement feature
  returned 400 and a valid feature without credentials returned 401.
  Unauthenticated dashboard requests returned 307, including a request using
  a historical middleware-subrequest bypass header. This test had no Supabase
  credentials and does not prove authenticated authorization.
- Local unsubscribe confirmation form and success message rendered; no
  unsubscribe POST or database mutation was performed. A local dialogue
  comprehension action and the limited production viewport checks above passed.
- Production unauthenticated dashboard returned 307 with `noindex`; live
  homepage and dialogue canonicals and sitemap still pointed to the old host.
- Against a local mock service, the recovery request targeted the intended
  callback, a mocked callback reached the reset form, mismatched passwords
  caused no update request, and matching passwords caused one mock update.
  This does not establish that real Supabase recovery works.

**Inspected, not verified end to end**

- SQL schema/RLS/function declarations, social scoring, entitlement and
  marketing source, authentication redirects, SRS and quiz logic, local/cloud
  progress handling, speech consent, localization and metadata.
- A local browser test using `127.0.0.1` observed CORS errors from protected
  link prefetches redirected to `localhost` by the local Next server. The
  dialogue interaction still worked; this local hostname difference was not
  established as a production defect.

**Not tested / requires external access or manual review**

- Registration, email confirmation, Google login, session persistence,
  logout, cross-device sync, onboarding, every quiz mode, microphone/audio,
  Arabic RTL, settings, social interactions and error states with real users.
- Actual Supabase migrations, two-user RLS/storage isolation, integrity,
  duplicate database records, SQL query plans, backups and restoration.
- Vercel environment values and deployed version, Supabase redirect settings,
  production email delivery, Google Search Console, Lighthouse, real-device
  performance, external JSON-LD validation and legal compliance.
- No lint command was run because no project lint script or configuration was
  present. The build's type-check is not a substitute for configured ESLint.

## Required actions before launch

1. Review and test these source changes in staging; deploy the patched build
   only after confirming the supported Node runtime and all auth, email and
   learning journeys. Re-run dependency audit after deployment.
2. Set the correct Vercel Production site URL, redeploy and verify the live
   canonical, OG URLs, sitemap and robots. Configure Supabase Site URL and
   exact callback allowlist, then verify both Google and email auth.
3. Test RLS and APIs with two disposable users against staging, verify applied
   migrations and storage policies, and test backup restoration. Do not run
   seed or migrations against production without a reviewed plan and approval.
4. Verify recovery with real staging accounts and establish account deletion,
   policies, retention and consent processes; obtain appropriate legal and
   accessibility review.
5. Test core learning, sync, all quiz modes, speech permissions, RTL, mobile
   keyboard and error states with representative browsers and devices.
6. Have educational content reviewed by qualified humans. Measure Core Web
   Vitals and configure privacy-conscious error monitoring and analytics.
7. Keep marketing capture and paid entitlements inactive until their separate
   security, delivery, privacy and operational prerequisites are verified.

After launch blockers are resolved, revisit deduplicated quiz history,
server-verified competitive scoring, tracked build artifacts, lint/CI, sitemap
dates, 404 handling and privacy-conscious product analytics.
