/** Vacancies on one page of the list. */
export const PAGE_SIZE = 20;

/** One person's request reads boards for everyone, so the whole site shares this pause. */
export const REFRESH_PAUSE_MINUTES = 10;

/** When a new check may be asked for, given the last one. Null means it may run now. */
export function nextRefreshAt(refreshedAt: Date | null, now = new Date()): Date | null {
  if (!refreshedAt) return null;
  const next = new Date(refreshedAt.getTime() + REFRESH_PAUSE_MINUTES * 60_000);
  return next > now ? next : null;
}
