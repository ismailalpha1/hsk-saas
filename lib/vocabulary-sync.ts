export type VocabularyRow = { word_id: number; is_favorite: boolean; note: string };

export function mergeVocabulary(
  favorites: number[],
  notes: Record<number, string>,
  remote: VocabularyRow[],
) {
  const remoteIds = new Set(remote.map(row => row.word_id));
  const mergedNotes = { ...notes };
  for (const row of remote) {
    if (row.note) mergedNotes[row.word_id] = row.note;
    else delete mergedNotes[row.word_id];
  }
  return {
    favorites: [
      ...favorites.filter(id => !remoteIds.has(id)),
      ...remote.filter(row => row.is_favorite).map(row => row.word_id),
    ],
    notes: mergedNotes,
  };
}
