import { createClient } from "@supabase/supabase-js";
import fs from "fs";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const rows = JSON.parse(fs.readFileSync("data/words.json", "utf8"));
const words = rows.map((r, i) => ({ id: i + 1, hanzi: r[0], pinyin: r[1], level: r[2] }));
const tr = rows.flatMap((r, i) => ["en", "ar", "fr"].map((l, j) => ({ word_id: i + 1, lang: l, meaning: r[3 + j] })));
async function up(table, data, size) {
  for (let i = 0; i < data.length; i += size) {
    const { error } = await sb.from(table).upsert(data.slice(i, i + size));
    if (error) throw error;
  }
}
await up("words", words, 500);
await up("word_translations", tr, 1500);
console.log(`Seeded ${words.length} words`);
