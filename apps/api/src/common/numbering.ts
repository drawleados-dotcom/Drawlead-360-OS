/**
 * Human-friendly sequential numbers per business (INV-0001, UHID-000123…).
 * Starts from count+1 and skips taken values, so gaps or deletions are safe.
 */
export async function nextNumber(
  prefix: string,
  width: number,
  count: () => Promise<number>,
  taken: (candidate: string) => Promise<boolean>,
): Promise<string> {
  let n = (await count()) + 1;
  for (;;) {
    const candidate = `${prefix}${String(n).padStart(width, '0')}`;
    if (!(await taken(candidate))) return candidate;
    n += 1;
  }
}
