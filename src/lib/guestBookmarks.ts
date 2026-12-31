export const GUEST_SAVED_EVENTS_SESSION_KEY = 'vitap_guest_saved_events_v1';
export const MAX_SAVED_EVENTS = 200;

export function normalizeSavedEventIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_SAVED_EVENTS) break;
  }
  return result;
}

export function mergeSavedEventIds(existing: string[], incoming: string[]): string[] {
  return normalizeSavedEventIds([...existing, ...incoming]);
}

function getSafeSessionStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readGuestSavedEventIds(storage?: Storage | null): string[] {
  const store = getSafeSessionStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(GUEST_SAVED_EVENTS_SESSION_KEY);
    if (!raw) return [];
    return normalizeSavedEventIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeGuestSavedEventIds(ids: string[], storage?: Storage | null): string[] {
  const normalized = normalizeSavedEventIds(ids);
  const store = getSafeSessionStorage(storage);
  if (store) {
    try {
      if (normalized.length === 0) {
        store.removeItem(GUEST_SAVED_EVENTS_SESSION_KEY);
      } else {
        store.setItem(GUEST_SAVED_EVENTS_SESSION_KEY, JSON.stringify(normalized));
      }
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }
  return normalized;
}

export function clearGuestSavedEventIds(storage?: Storage | null): void {
  const store = getSafeSessionStorage(storage);
  if (!store) return;
  try {
    store.removeItem(GUEST_SAVED_EVENTS_SESSION_KEY);
  } catch {
    // Ignore storage errors.
  }
}
