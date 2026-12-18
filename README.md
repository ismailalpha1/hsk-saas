# Xuevia (Next.js + Supabase)

HSK vocabulary learning with English, Arabic, and French support (including Arabic RTL), flashcards, four quiz modes, spaced repetition, and progress tracking.

## Run locally (works without Supabase, progress saved in the browser)
    npm install && npm run dev

Run the spaced-repetition tests with `npm test` (Node.js 22.6 or newer).

## Daily sessions and progress
The dashboard links to a guided 5-, 15-, or 30-minute session with due reviews, new words, listening, and a daily quiz. The statistics page shows retention based on recorded SRS answers, review queue size, repeated misses, study time, recent activity, and HSK-level progress.

Word review progress and quiz results sync to Supabase for signed-in users. The dashboard's activity history, lifetime XP, and study time remain browser-local; the social league has its own server-recorded weekly score and streak.

The public homepage at `/` and 15 localized starter dialogues at `/dialogues` are available without an account. The email preference page at `/unsubscribe` is also public and requires a valid token plus a deliberate POST to update marketing consent. All other application pages require a signed-in Supabase account; unauthenticated visits are redirected to `/login`, and after signing in users return to their requested page. This route check verifies the user on the server using Supabase auth cookies. The login page supports email/password registration and Google OAuth, with email confirmation and OAuth completed through `/auth/callback`. Configure the app origin and `/auth/callback` in Supabase Authentication → URL Configuration → Redirect URLs. The learning dashboard is at `/dashboard`, and account details and learning statistics are available at `/profile`. First-time visitors choose an available HSK starting level and interface language, then can begin a short vocabulary lesson immediately. The course path groups existing vocabulary into versioned 10-word lessons and 4-lesson units. A lesson is recorded as passed only after scoring at least 60% on its lesson check; unit checks are generated from the unit's existing vocabulary. The dialogues include Chinese, pinyin, English/French/Arabic translations, key vocabulary, comprehension questions, and sentence-building prompts. Sentence builder includes six curated prompts for each available vocabulary level, HSK 1–4. Change `COURSE_MAP.version` in `data/course-map.ts` when changing the word order or grouping so prior lesson completion remains associated with the previous course version.

Word audio currently uses browser speech synthesis when no recorded audio URL exists. There is no Vapi/OpenAI conversation integration or microphone-based pronunciation assessment in this repository.

The protected `/speaking` page offers eleven guided sentences across everyday situations, drawn from existing dialogues. It uses browser speech recognition when available; the learner must check an explicit consent box and allow the browser's microphone permission first. Audio is processed by the browser's speech service, which may send it to its provider. Xuevia does not upload or persist audio or transcripts, but browser/provider processing and retention are governed by their own policies and are not controlled or verified by Xuevia. Exercise completion is held in page memory only. Transcript matching can give limited wording and vocabulary feedback; it does not score tones or pronunciation.

## Enable accounts + cloud progress
For an existing deployment, do not run migrations or the seed script without a
reviewed plan and backup. The seed assigns vocabulary IDs by row position;
reordering or inserting rows can associate existing progress with different words.

1. Run `supabase/schema.sql` in the Supabase SQL editor. For an existing installation, run `supabase/phase1.sql` to add review statistics and personal vocabulary.
2. Run `supabase/social.sql` after the base schema. It adds opt-in username discovery, friend requests, private weekly leagues, and server-recorded review/quiz XP.
3. Run `supabase/learning.sql` after the base schema and social migration. It adds per-user learning settings, lesson completion, and an idempotent review RPC.
4. Run `supabase/entitlements.sql` after the base schema to add server-verified feature checks and trusted per-user premium grants.
5. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Set `NEXT_PUBLIC_SITE_URL` to the production HTTPS origin (for example, `https://www.xuevia.app`) in Vercel's Production environment; the SEO metadata uses `https://xuevia.vercel.app` only when this value is unset. Do not set it to a preview deployment URL. Enable Email auth in Supabase; enable Google under Authentication → Providers and configure its OAuth client credentials and redirect URL.
   For hosting, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the host's environment settings for the deployment environment, then trigger a fresh build/deploy. Next.js embeds `NEXT_PUBLIC_*` values into the browser bundle at build time; adding them only to the running server or to your local `.env.local` is not sufficient. The anon/publishable key is intended for browser use with RLS; never put the service-role key or database password in a `NEXT_PUBLIC_*` variable.
6. Set the Supabase Site URL to your production app origin and add the exact production app callback URL (`https://your-domain.example/auth/callback`) to Authentication → URL Configuration → Redirect URLs. In Google Cloud, add Supabase's provider callback (`https://<project-ref>.supabase.co/auth/v1/callback`) as the Google OAuth client's Authorized redirect URI; enter that client's ID and secret in Supabase Authentication → Providers → Google. These are different callback URLs. OAuth and email confirmation return to the app's `/auth/callback` route and then redirect to the requested internal page or `/dashboard`. Rebuild/redeploy after changing hosting environment variables.
   Password recovery uses the same callback with `next=/reset-password`. The learner must request and open the recovery email in the same browser because this flow uses PKCE. Configure Supabase's recovery email template and allowed redirect URLs to preserve the requested callback, then verify the complete flow in staging. The reset page requires an authenticated session and can also update the password of an already signed-in account.
7. Run `npm run seed` to load `data/words.json` into the database.

## Email marketing (provider undecided)

The Starter Pack PDF is available without an account at `/assets/pdf/Starter_Pack.pdf` from the public homepage. An optional email-copy request is stored separately from marketing consent: requesting the pack does not subscribe the person to marketing. A registrant's account/security mail continues to use Supabase Auth and is not sent through marketing subscriptions.

The provider-independent data model and server endpoints are in `supabase/email-marketing.sql`, `lib/server/email-marketing.ts`, and `app/api/marketing/`. Apply the SQL migration before enabling lead capture. It creates private lead, consent-audit, subscription, rate-limit, outbox, and normalized provider-event tables; client roles have no access. The auth-user trigger cancels queued nurture jobs for a matching lead and queues a sequence-exit command. Marketing sends are re-checked against active consent and registration immediately before dispatch. A future adapter can be added under `lib/server/` and registered through `lib/server/email-marketing-provider-registry.ts`, without changing the signup or lead-capture UI.

No email provider or provider credentials are configured. Until an adapter is selected and registered, the outbox intentionally remains queued; the dispatch and webhook endpoints return an explicit configuration error rather than reporting delivery. The Starter Pack is publicly downloadable at `/assets/pdf/Starter_Pack.pdf`; email delivery still requires its absolute deployed URL and a configured provider.

### Configuration required before delivery

Already used by the app:

- `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for server-only access to the private marketing tables. Never expose the service-role key to browser code.

After choosing a provider, configure these on the server/host (not in client code or committed files):

- `XUEVIA_EMAIL_PROVIDER`: registered adapter identifier.
- The provider's server API key/secret; its variable name and scopes depend on the provider selected. Use separate credentials for production and test environments.
- A verified sender identity/domain and DNS authentication records (SPF, DKIM, and DMARC), plus approved From and Reply-To addresses.
- Provider template identifiers/content for the requested Starter Pack and each localized nurture message. No email copy, cadence, or provider template IDs have been invented here.
- A webhook signing secret and HTTPS webhook URL at `/api/marketing/webhook`, configured for delivery, click, bounce, and unsubscribe events. The adapter must verify signatures against the raw body before normalizing events.

App-side server configuration:

- `XUEVIA_MARKETING_CAPTURE_ENABLED=true`: explicit production enable switch. Leave unset/false until the migration is applied, the Starter Pack and provider are configured, and the privacy/retention requirements are finalized.
- `XUEVIA_APP_URL`: canonical HTTPS app origin used for unsubscribe links.
- `XUEVIA_STARTER_PACK_URL`: the absolute public PDF URL, for example `https://your-domain.example/assets/pdf/Starter_Pack.pdf`.
- `XUEVIA_UNSUBSCRIBE_SECRET`: high-entropy server-only secret used to create opaque unsubscribe tokens; only token hashes are persisted.
- `XUEVIA_MARKETING_RATE_LIMIT_SECRET`: high-entropy secret used to HMAC rate-limit buckets; raw requester IP addresses are not stored.
- `XUEVIA_MARKETING_CRON_SECRET`: high-entropy bearer secret for trusted scheduled calls to `/api/marketing/dispatch` and `/api/marketing/nurture`.
- A hosting scheduler to call the dispatch endpoint, with a cadence chosen to meet the eventual campaign's delivery expectations.

The future adapter contract separates transactional `sendTransactional` from consent-gated `sendMarketing`, and includes contact tags, unsubscribe, sequence exit, event verification, and event normalization. The trusted nurture endpoint accepts per-sequence template keys and delay minutes; no nurture series is scheduled until consent, content, and timing are explicitly configured. The unsubscribe page requires a deliberate POST, so link scanners following a URL do not silently unsubscribe someone. Increment the stored consent-policy version whenever the opt-in wording or policy changes. Review the applicable privacy policy, lawful basis, retention/deletion period, and regional marketing requirements before production use.

## Feature entitlements
`supabase/entitlements.sql` defines stable feature keys and the `has_feature_access` database function. Core HSK 1–3 learning, vocabulary, essential exercises, and progress are always allowed. HSK 4–5, advanced conversations, and premium tools require an unexpired row in `user_feature_entitlements`; only a trusted Supabase administrator or server-side service role should create those grants. The `GET /api/entitlements?feature=...` endpoint validates the Supabase bearer token and asks the database for the decision. Do not treat a frontend visibility check as authorization: protected content/API routes must call the same database check before returning protected data. No prices, payment provider, or premium restrictions are active.

The current vocabulary bundle and public `words`/`word_translations` tables remain readable; they are not yet a protected premium-content source. Move any content that is eventually designated premium behind an authorized server/data path before activating an HSK paywall. HSK 4 remains available as it is today.

The shared design tokens live in `app/globals.css` and follow the Xuevia palette, with light/dark system preference support and a saved theme toggle. Font stacks name Plus Jakarta Sans, Inter, Noto Sans SC, and Noto Sans Arabic, with system fallbacks; font files are not currently bundled.

Social profiles and friend discovery start private. Users must opt in to exact-username discovery and separately opt in to the friends-only weekly league. Weekly league scores are generated from review and quiz events recorded after `social.sql` is applied; historical local XP is not imported. The dashboard's lifetime XP remains browser-local, while the social page shows server-recorded weekly XP and streak. The social page also supports 1v1 friend quizzes and invite-code-only study groups with shared review challenges.

The login page supports email/password registration and login, plus Google OAuth (including Gmail accounts). Configure Google OAuth in Supabase before enabling that button in production. When someone first signs in on a browser, their local review progress and saved vocabulary are copied into their account only for words that do not already have cloud records; existing cloud progress remains authoritative.

The profile page provides an email link to request account deletion. Sending an email does not delete data: an operator must verify the requester's identity and review the request before taking action. Retention periods, backup handling and deletion procedures still require an approved policy before launch.

Lead capture uses Vercel's `x-vercel-forwarded-for` header for its IP-based rate limit and fails closed outside Vercel or when the address is unavailable. Any other hosting environment requires a separately verified trusted-proxy IP implementation before enabling capture.

## Add vocabulary
Use CSV files with the header `hanzi,pinyin,level,en,ar,fr`; fields must not contain commas. Pass multiple files to combine levels before seeding:
    node scripts/csv-to-json.mjs data/hsk1.csv data/hsk2.csv data/HSK3.csv data/hsk4.csv
    npm run seed
The converter replaces `data/words.json` with the rows from the supplied files.
The current dataset contains 300 HSK 1, 276 HSK 2, 287 HSK 3, and 500 HSK 4 words; HSK 5–6 vocabulary has not been added yet. The vocabulary source does not currently contain a curated chapter sequence, practical dialogue curriculum, or unit-specific assessment content.

## Structure
- `lib/words.ts` vocabulary loader (bundled JSON when Supabase is not configured; database errors are surfaced) · `lib/srs.ts` review scheduling · `lib/store.ts` state + sync · `lib/i18n.ts` UI strings
- `app/` pages: dashboard/onboarding, daily session, statistics, social, learning path, vocabulary, flashcards, quizzes, login, and the entitlement check API · `supabase/learning.sql` user learning data + RLS · `supabase/entitlements.sql` feature checks
- New quiz mode = add a case in `app/quiz/page.tsx`. New language = add a column in `word_translations` and a block in `i18n.ts`.
