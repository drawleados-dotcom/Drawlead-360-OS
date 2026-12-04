// A visitor who opens their generated link (/event/boss2026-4821?k=…) is signed in
// and taken to their OS home (/agency, /health, …). The address bar then shows the
// generated link again, without its key, so the URL they see is the one they were sent.
// Kept per tab (sessionStorage), so other tabs are not affected.

const PENDING_KEY = 'dl_entry_pending';
const ENTRY_KEY = 'dl_entry_url';
/** A pending rewrite older than this is dropped: it only applies to the landing right after the link. */
const PENDING_MS = 30_000;

function session(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export const entryUrl = {
  /** After the link signs in: show `path` once the OS home has opened. */
  start(path: string) {
    const s = session();
    s?.setItem(ENTRY_KEY, path);
    s?.setItem(PENDING_KEY, JSON.stringify({ path, at: Date.now() }));
  },
  /** The generated link this tab was opened from, if any (a refresh of it needs no key again). */
  remembered(): string | null {
    return session()?.getItem(ENTRY_KEY) ?? null;
  },
  /** The path to show now, or null. */
  pending(): string | null {
    try {
      const p = JSON.parse(session()?.getItem(PENDING_KEY) ?? 'null') as { path: string; at: number } | null;
      return p && Date.now() - p.at < PENDING_MS ? p.path : null;
    } catch {
      return null;
    }
  },
  /** Shows the generated link in the address bar (the page itself stays the OS home). */
  show(path: string) {
    session()?.removeItem(PENDING_KEY);
    window.history.replaceState(window.history.state, '', path);
  },
};
