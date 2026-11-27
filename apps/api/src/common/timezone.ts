/** Minutes east of UTC for a timezone at a given instant (e.g. Asia/Kolkata → 330). */
export function tzOffsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** The UTC instant of a wall-clock date + "HH:MM" in a timezone. */
export function zonedDateTime(day: string, hhmm: string, timeZone: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const offset = tzOffsetMinutes(guess, timeZone);
  return new Date(guess.getTime() - offset * 60_000);
}

/** Wall-clock weekday (0=Sun) and "HH:MM" of an instant in a timezone. */
export function zonedParts(at: Date, timeZone: string): { day: string; weekday: number; hhmm: string } {
  const local = new Date(at.getTime() + tzOffsetMinutes(at, timeZone) * 60_000);
  const iso = local.toISOString();
  return { day: iso.slice(0, 10), weekday: local.getUTCDay(), hhmm: iso.slice(11, 16) };
}

/** [start, end) of a wall-clock day in a timezone, as UTC instants. */
export function zonedDayRange(day: string, timeZone: string): { start: Date; end: Date } {
  const start = zonedDateTime(day, '00:00', timeZone);
  const [y, m, d] = day.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { start, end: zonedDateTime(next, '00:00', timeZone) };
}
