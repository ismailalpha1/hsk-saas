import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeVocabulary } from "./vocabulary-sync.ts";

test("remote vocabulary overrides stale favorites and cleared notes", () => {
  assert.deepEqual(mergeVocabulary([1, 2], { 1: "old", 2: "local", 3: "stale" }, [
    { word_id: 1, is_favorite: false, note: "" },
    { word_id: 3, is_favorite: true, note: "remote" },
  ]), { favorites: [2, 3], notes: { 2: "local", 3: "remote" } });
});
