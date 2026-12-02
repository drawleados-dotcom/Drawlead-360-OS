'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { api, apiGlobal, activeBusiness, tokens } from './api';
import {
  Account,
  Business,
  ApiUser,
  MeResponse,
  TenantContextDto,
} from './types';

interface SessionState {
  ready: boolean;
  user: ApiUser | null;
  accounts: Account[];
  businesses: Business[];
  activeBusinessId: string | null;
  activeBusiness: Business | null;
  permissions: Set<string>;
  hasPermission: (key: string) => boolean;
  /** Industry products active for the business, e.g. ["construction"]. */
  products: string[];
  hasProduct: (key: string) => boolean;
  /** Client-portal-only user (Construction OS "Client" role). */
  isPortalOnly: boolean;
  setActiveBusiness: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  /** Signs out, then navigates to `redirectTo` (default /Landingpage#signin). */
  logout: (redirectTo?: string) => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [products, setProducts] = useState<string[]>([]);

  const loadContext = useCallback(async (businessId: string | null) => {
    if (!businessId) {
      setPermissions(new Set());
      setProducts([]);
      return;
    }
    try {
      const ctx = await api<TenantContextDto>('/me/context');
      setPermissions(new Set(ctx.permissions));
      setProducts(ctx.products ?? []);
    } catch {
      setPermissions(new Set());
      setProducts([]);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    if (!tokens.access()) {
      setReady(true);
      return;
    }
    try {
      const me = await apiGlobal<MeResponse>('/me');
      setUser(me.user);
      setAccounts(me.accounts);
      setBusinesses(me.businesses);

      const stored = activeBusiness.get();
      const resolved =
        (stored && me.businesses.find((b) => b.id === stored)?.id) ||
        me.businesses[0]?.id ||
        null;
      if (resolved) activeBusiness.set(resolved);
      setActiveBusinessId(resolved);
      await loadContext(resolved);
    } catch {
      tokens.clear();
      setUser(null);
    } finally {
      setReady(true);
    }
  }, [loadContext]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const setActive = useCallback(
    async (id: string) => {
      activeBusiness.set(id);
      setActiveBusinessId(id);
      await loadContext(id);
    },
    [loadContext],
  );

  const logout = useCallback(async (redirectTo = '/Landingpage#signin') => {
    const refreshToken = tokens.refresh();
    if (refreshToken) {
      try {
        await apiGlobal('/auth/logout', { method: 'POST', body: { refreshToken } });
      } catch {
        /* ignore */
      }
    }
    tokens.clear();
    activeBusiness.clear();
    // Hard navigation: clearing `user` client-side would trip the (app) layout's
    // auth guard, which replaces the route with /Landingpage#signin and overrides redirectTo.
    window.location.assign(redirectTo);
  }, []);

  const value = useMemo<SessionState>(() => {
    const active = businesses.find((b) => b.id === activeBusinessId) ?? null;
    return {
      ready,
      user,
      accounts,
      businesses,
      activeBusinessId,
      activeBusiness: active,
      permissions,
      hasPermission: (key: string) =>
        !!user?.isSuperAdmin || permissions.has(key),
      products,
      hasProduct: (key: string) => products.includes(key),
      isPortalOnly:
        !user?.isSuperAdmin &&
        permissions.has('portal.view') &&
        ![...permissions].some((p) => p.endsWith('.dashboard.view')),
      setActiveBusiness: setActive,
      refresh: bootstrap,
      logout,
    };
  }, [
    ready,
    user,
    accounts,
    businesses,
    activeBusinessId,
    permissions,
    products,
    setActive,
    bootstrap,
    logout,
  ]);

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return ctx;
}
