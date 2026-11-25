# HSK Learn (Next.js + Supabase)

HSK 1-6 (HSK 3.0), UI and meanings in English / Arabic / French (RTL supported), flashcards, 4 quiz modes, spaced repetition, streak and XP.

## Run locally (works without Supabase, progress saved in the browser)
    npm install && npm run dev

Run the spaced-repetition tests with `npm test` (Node.js 22.6 or newer).

## Enable accounts + cloud progress
1. Run `supabase/schema.sql` in the Supabase SQL editor. For an existing installation, run `supabase/phase1.sql` to add review statistics and personal vocabulary.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Enable Email auth.
3. Run `npm run seed` to load `data/words.json` into the database.

## Add vocabulary
Use CSV files with the header `hanzi,pinyin,level,en,ar,fr`; fields must not contain commas. Pass multiple files to combine levels before seeding:
    node scripts/csv-to-json.mjs data/hsk1.csv data/hsk2.csv data/HSK3.csv
    npm run seed
The converter replaces `data/words.json` with the rows from the supplied files.
The current dataset contains 300 HSK 1, 150 HSK 2, and 287 HSK 3 words; HSK 4–6 vocabulary has not been added yet.

## Structure
- `lib/words.ts` content loader (DB first, JSON fallback) · `lib/srs.ts` SM-2 · `lib/store.ts` state + sync · `lib/i18n.ts` UI strings
- `app/` pages: dashboard, learning path, vocabulary, flashcards, quizzes, login · `supabase/schema.sql` tables + RLS
- New quiz mode = add a case in `app/quiz/page.tsx`. New language = add a column in `word_translations` and a block in `i18n.ts`.
