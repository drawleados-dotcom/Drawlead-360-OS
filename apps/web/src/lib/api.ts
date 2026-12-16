import { SessionResponse } from './types';

const BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const ACCESS_KEY = 'dl_access';
const REFRESH_KEY = 'dl_refresh';
const BUSINESS_KEY = 'dl_business';

// ── Token / active-business storage (client only) ────────────────────────────
/**
 * Inside an iframe (an event screen showing a customer's Business OS) the
 * session lives in the tab's sessionStorage, so it never replaces the staff
 * session of the page around it, and it ends when the screen's tab closes.
 */
function store(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    if (window.self !== window.top) return window.sessionStorage;
    return window.sessionStorage.getItem(TAB_SESSION_KEY) ? window.sessionStorage : window.localStorage;
  } catch {
    return window.sessionStorage; // a cross-origin parent: treat as framed
  }
}

/**
 * Set in a tab where a customer signed in (their preview link, or the login
 * form with their Unique ID) while this browser holds a Super Admin session:
 * that tab keeps the customer session to itself, so the Super Admin's other
 * tabs stay signed in as Super Admin.
 */
const TAB_SESSION_KEY = 'dl_tab_session';

function isStaffToken(token: string | null): boolean {
  if (!token) return false;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part)).isSuperAdmin === true;
  } catch {
    return false;
  }
}

export const tokens = {
  access: () => store()?.getItem(ACCESS_KEY) ?? null,
  refresh: () => store()?.getItem(REFRESH_KEY) ?? null,
  set(access: string, refresh: string) {
    if (typeof window !== 'undefined' && window.self === window.top) {
      try {
        const staffHere = isStaffToken(window.localStorage.getItem(ACCESS_KEY)) || !!window.sessionStorage.getItem(TAB_SESSION_KEY);
        if (isStaffToken(access)) window.sessionStorage.removeItem(TAB_SESSION_KEY);
        else if (staffHere) window.sessionStorage.setItem(TAB_SESSION_KEY, '1');
      } catch {
        /* no storage */
      }
    }
    store()?.setItem(ACCESS_KEY, access);
    store()?.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    store()?.removeItem(ACCESS_KEY);
    store()?.removeItem(REFRESH_KEY);
  },
};

/** Admin preview tab: the customer session the iframe on this page opens with (see store()). */
export function setFramedSession(s: SessionResponse) {
  window.sessionStorage.setItem(ACCESS_KEY, s.accessToken);
  window.sessionStorage.setItem(REFRESH_KEY, s.refreshToken);
  if (s.defaultBusinessId) window.sessionStorage.setItem(BUSINESS_KEY, s.defaultBusinessId);
}

/** Event screens: forget the customer session their preview iframe kept in this tab (see store()). */
export function clearFramedSession() {
  try {
    for (const key of [ACCESS_KEY, REFRESH_KEY, BUSINESS_KEY]) window.sessionStorage.removeItem(key);
  } catch {
    /* no storage: nothing kept */
  }
}

export const activeBusiness = {
  get: () => store()?.getItem(BUSINESS_KEY) ?? null,
  set(id: string) {
    store()?.setItem(BUSINESS_KEY, id);
  },
  clear() {
    store()?.removeItem(BUSINESS_KEY);
  },
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Attach X-Business-Id. Defaults to the active business when true/omitted on tenant routes. */
  businessId?: string | null;
  auth?: boolean;
}

async function raw<T>(path: string, opts: RequestOptions, retry = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (opts.auth !== false) {
    const token = tokens.access();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const biz = opts.businessId === undefined ? undefined : opts.businessId;
  if (biz) headers['X-Business-Id'] = biz;

  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  });

  if (res.status === 401 && retry && opts.auth !== false) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return raw<T>(path, opts, false);
    }
  }

  if (!res.ok) {
    let message = res.statusText;
    try {
      const data = await res.json();
      message = Array.isArray(data.message)
        ? data.message.join(', ')
        : data.message ?? message;
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = tokens.refresh();
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      tokens.clear();
      return false;
    }
    const data = (await res.json()) as SessionResponse;
    tokens.set(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

/** Fetch against a tenant route using the currently active business. */
export function api<T>(path: string, opts: Omit<RequestOptions, 'businessId'> = {}) {
  return raw<T>(path, { ...opts, businessId: activeBusiness.get() });
}

/** Fetch against a non-tenant route (no X-Business-Id). */
export function apiGlobal<T>(path: string, opts: Omit<RequestOptions, 'businessId'> = {}) {
  return raw<T>(path, { ...opts, businessId: null });
}

/** Multipart upload to a tenant route (the browser sets the boundary header). */
export async function apiUpload<T>(path: string, form: FormData, retry = true): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokens.access();
  if (token) headers.Authorization = `Bearer ${token}`;
  const biz = activeBusiness.get();
  if (biz) headers['X-Business-Id'] = biz;
  const res = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: form });
  if (res.status === 401 && retry && (await tryRefresh())) return apiUpload<T>(path, form, false);
  if (!res.ok) {
    let message = res.statusText;
    try {
      const data = await res.json();
      message = Array.isArray(data.message) ? data.message.join(', ') : data.message ?? message;
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, res.status === 413 ? 'File is too large' : message);
  }
  return res.json() as Promise<T>;
}

/** Absolute URL for an API-signed file path (photos, document downloads). */
export function fileUrl(path: string | null | undefined): string | null {
  return path ? `${BASE}${path}` : null;
}

export const BASE_URL = BASE;
