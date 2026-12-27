/**
 * Normalizes a category label for reliable, alias-aware filtering
 * without modifying stored Firestore values or using fragile substring matching.
 */
export function normalizeCategoryKey(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

const CATEGORY_ALIAS_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ['cultural', 'cultural events', 'cultural event', 'culture', 'cultural fest', 'cultural fests', 'fests'],
  ['clubs', 'club', 'club activities', 'club activity', 'club events', 'club event'],
  ['hackathons', 'hackathon'],
  ['workshops', 'workshop'],
  ['seminars', 'seminar', 'guest lecture', 'guest lectures', 'talk', 'talks'],
  ['sports', 'sport', 'athletics', 'tournaments'],
  ['technical', 'technical events', 'technical event', 'tech', 'tech events', 'tech event'],
  ['competitions', 'competition', 'contest', 'contests'],
  ['career opportunities', 'career opportunity', 'career', 'placements', 'placement'],
];

const CANONICAL_BY_ALIAS: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const group of CATEGORY_ALIAS_GROUPS) {
    const canonical = group[0];
    for (const alias of group) {
      map.set(normalizeCategoryKey(alias), canonical);
    }
  }
  return map;
})();

export function getCanonicalCategoryKey(raw?: string | null): string {
  const normalized = normalizeCategoryKey(raw);
  if (!normalized) return '';
  return CANONICAL_BY_ALIAS.get(normalized) ?? normalized;
}

/**
 * Returns true when an event's category matches the selected filter category
 * (exact normalized match or known canonical alias — never loose substring matching).
 */
export function matchesEventCategory(
  eventCategory?: string | null,
  selectedCategory?: string | null,
): boolean {
  const filterKey = getCanonicalCategoryKey(selectedCategory);
  if (!filterKey || filterKey === 'all') return true;
  const eventKey = getCanonicalCategoryKey(eventCategory);
  if (!eventKey) return false;
  return eventKey === filterKey;
}

/**
 * Deduplicates category filter options by canonical key while preserving
 * the first display label and keeping genuinely distinct categories intact.
 */
export function dedupeFilterCategories<T extends string>(categories: ReadonlyArray<T>): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const raw of categories) {
    const key = getCanonicalCategoryKey(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(raw);
  }
  return result;
}
