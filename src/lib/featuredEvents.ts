import type { CampusEvent } from '../types';

export const DEFAULT_FEATURED_AUTOPLAY_SECONDS = 5;
export const MIN_FEATURED_AUTOPLAY_SECONDS = 2;
export const MAX_FEATURED_AUTOPLAY_SECONDS = 30;

export function clampAutoplaySeconds(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_FEATURED_AUTOPLAY_SECONDS;
  return Math.max(
    MIN_FEATURED_AUTOPLAY_SECONDS,
    Math.min(MAX_FEATURED_AUTOPLAY_SECONDS, Math.round(num)),
  );
}

export function isEligibleForFeaturedCarousel(ev: CampusEvent): boolean {
  return (
    ev.publishState === 'Published' &&
    ev.featured === true &&
    ev.lifecycleStatus !== 'Cancelled' &&
    ev.lifecycleStatus !== 'Completed'
  );
}

/**
 * Returns eligible featured events ordered according to `orderedIds`,
 * appending any newly featured events not yet present in `orderedIds`.
 */
export function orderFeaturedEvents(
  events: CampusEvent[],
  orderedIds: string[],
): CampusEvent[] {
  const eligible = events.filter(isEligibleForFeaturedCarousel);
  const rankMap = new Map<string, number>();
  orderedIds.forEach((id, index) => {
    if (typeof id === 'string' && !rankMap.has(id)) {
      rankMap.set(id, index);
    }
  });

  return [...eligible].sort((a, b) => {
    const rankA = rankMap.get(a.id);
    const rankB = rankMap.get(b.id);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.isoDate.localeCompare(b.isoDate);
  });
}

/**
 * Computes a clean deduplicated list of featured event IDs containing only
 * currently eligible published events in display order.
 */
export function normalizeFeaturedOrderIds(
  events: CampusEvent[],
  orderedIds: string[],
): string[] {
  return orderFeaturedEvents(events, orderedIds)
    .map((ev) => ev.id)
    .slice(0, 100);
}
