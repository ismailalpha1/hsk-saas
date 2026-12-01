// Usage: node scripts/csv-to-json.mjs data/hsk1.csv data/hsk2.csv data/HSK3.csv data/hsk4.csv
// CSV columns: hanzi,pinyin,level,en,ar,fr; fields must not contain commas.
import fs from "node:fs";

const files = process.argv.slice(2);
if (files.length === 0) throw new Error("Provide one or more HSK CSV files.");

const header = "hanzi,pinyin,level,en,ar,fr";
const rows = [];
for (const file of files) {
  const content = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim();
  if (!content) throw new Error(`${file} is empty.`);
  const [fileHeader, ...lines] = content.split(/\r?\n/);
  if (fileHeader !== header) throw new Error(`${file} must start with: ${header}`);
  for (const [index, line] of lines.entries()) {
    const fields = line.split(",");
    if (fields.length !== 6) throw new Error(`${file}:${index + 2} must contain exactly six columns.`);
    const [hanzi, pinyin, rawLevel, en, ar, fr] = fields;
    const level = Number(rawLevel);
    if (!hanzi || !pinyin || !Number.isInteger(level) || level < 1 || level > 9 || !en || !ar || !fr) {
      throw new Error(`${file}:${index + 2} contains an empty or invalid field.`);
    }
    rows.push([hanzi, pinyin, level, en, ar, fr]);
  }
}

fs.writeFileSync("data/words.json", JSON.stringify(rows));
console.log(`Converted ${rows.length} words from ${files.length} CSV file(s).`);
