# Xuevia (Next.js + Supabase)

HSK vocabulary learning with English, Arabic, and French support (including Arabic RTL), flashcards, four quiz modes, spaced repetition, and progress tracking.

## Run locally (works without Supabase, progress saved in the browser)
    npm install && npm run dev

Run the spaced-repetition tests with `npm test` (Node.js 22.6 or newer).

## Daily sessions and progress
The dashboard links to a guided 5-, 15-, or 30-minute session with due reviews, new words, listening, and a daily quiz. The statistics page shows retention based on recorded SRS answers, review queue size, repeated misses, study time, recent activity, and HSK-level progress.

Word review progress and quiz results sync to Supabase for signed-in users. The dashboard's activity history, lifetime XP, and study time remain browser-local; the social league has its own server-recorded weekly score and streak.

First-time visitors choose an available HSK starting level and interface language, then can begin a short vocabulary lesson immediately. The course path groups existing vocabulary into versioned 10-word lessons and 4-lesson units. Unit checks are generated from the unit's existing vocabulary; no dialogue or assessment text is fabricated. Change `COURSE_MAP.version` in `data/course-map.ts` when changing the word order or grouping so prior lesson completion remains associated with the previous course version.

## Enable accounts + cloud progress
1. Run `supabase/schema.sql` in the Supabase SQL editor. For an existing installation, run `supabase/phase1.sql` to add review statistics and personal vocabulary.
2. Run `supabase/social.sql` after the base schema. It adds opt-in username discovery, friend requests, private weekly leagues, and server-recorded review/quiz XP.
3. Run `supabase/learning.sql` after the base schema and social migration. It adds per-user learning settings, lesson completion, and an idempotent review RPC.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Enable Email auth in Supabase; enable Google under Authentication → Providers and configure its OAuth client credentials and redirect URL.
5. Add your local and deployed app URLs to Supabase Authentication → URL Configuration (Site URL and Redirect URLs) so OAuth and email confirmation can return to the app.
6. Run `npm run seed` to load `data/words.json` into the database.

Social profiles and friend discovery start private. Users must opt in to exact-username discovery and separately opt in to the friends-only weekly league. Weekly league scores are generated from review and quiz events recorded after `social.sql` is applied; historical local XP is not imported. The dashboard's lifetime XP remains browser-local, while the social page shows server-recorded weekly XP and streak. The social page also supports 1v1 friend quizzes and invite-code-only study groups with shared review challenges.

The login page supports email/password registration and login, plus Google OAuth (including Gmail accounts). Configure Google OAuth in Supabase before enabling that button in production. When someone first signs in on a browser, their local review progress and saved vocabulary are copied into their account only for words that do not already have cloud records; existing cloud progress remains authoritative.

## Add vocabulary
Use CSV files with the header `hanzi,pinyin,level,en,ar,fr`; fields must not contain commas. Pass multiple files to combine levels before seeding:
    node scripts/csv-to-json.mjs data/hsk1.csv data/hsk2.csv data/HSK3.csv data/hsk4.csv
    npm run seed
The converter replaces `data/words.json` with the rows from the supplied files.
The current dataset contains 300 HSK 1, 150 HSK 2, 287 HSK 3, and 500 HSK 4 words; HSK 5–6 vocabulary has not been added yet. The vocabulary source does not currently contain a curated chapter sequence, practical dialogue curriculum, or unit-specific assessment content.

## Structure
- `lib/words.ts` vocabulary loader (bundled JSON when Supabase is not configured; database errors are surfaced) · `lib/srs.ts` review scheduling · `lib/store.ts` state + sync · `lib/i18n.ts` UI strings
- `app/` pages: dashboard/onboarding, daily session, statistics, social, learning path, vocabulary, flashcards, quizzes, login · `supabase/learning.sql` user learning data + RLS
- New quiz mode = add a case in `app/quiz/page.tsx`. New language = add a column in `word_translations` and a block in `i18n.ts`.
