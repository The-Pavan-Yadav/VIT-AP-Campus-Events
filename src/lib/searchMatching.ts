const SEPARATOR_PATTERN = /[\u2010-\u2015\u2212\-_/·|,:;.()[\]{}'"`“”‘’]+/g;
const WHITESPACE_PATTERN = /\s+/g;

/**
 * Normalizes text for predictable, punctuation-tolerant campus search:
 * - Lowercases text
 * - Treats hyphens, en dashes, em dashes, and common punctuation separators as spaces
 * - Collapses repeated whitespace and trims leading/trailing whitespace
 */
export function normalizeSearchText(input: string | undefined | null): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .toLowerCase()
    .replace(SEPARATOR_PATTERN, ' ')
    .replace(WHITESPACE_PATTERN, ' ')
    .trim();
}

/**
 * Splits a search query into normalized word tokens.
 */
export function tokenizeSearchQuery(query: string | undefined | null): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

/**
 * Checks whether every normalized query token matches within the combined searchable fields.
 * Uses strict normalized substring matching per token (no fuzzy false positives).
 */
export function matchesSearchQuery(
  query: string | undefined | null,
  fields: ReadonlyArray<string | ReadonlyArray<string> | undefined | null>,
): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;

  const parts: string[] = [];
  for (const field of fields) {
    if (!field) continue;
    if (typeof field === 'string') {
      if (field) parts.push(field);
    } else if (Array.isArray(field)) {
      for (const item of field) {
        if (item) parts.push(item);
      }
    }
  }

  const haystack = normalizeSearchText(parts.join(' '));
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}
