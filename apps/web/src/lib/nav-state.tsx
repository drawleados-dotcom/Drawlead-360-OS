'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

// Sidebar state shared by the sidebar and the top bar: collapsed to icons on
// desktop (remembered per browser), and an off-canvas drawer on phones.

interface NavState {
  collapsed: boolean;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

const KEY = 'dl_sidebar_collapsed';
const NavStateContext = createContext<NavState>({
  collapsed: false,
  toggleCollapsed: () => undefined,
  mobileOpen: false,
  setMobileOpen: () => undefined,
});

export function NavStateProvider({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(KEY) === '1');
    } catch {
      /* storage blocked: start expanded */
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(KEY, c ? '0' : '1');
      } catch {
        /* not remembered, still works */
      }
      return !c;
    });
  }, []);

  return (
    <NavStateContext.Provider value={{ collapsed, toggleCollapsed, mobileOpen, setMobileOpen }}>
      {children}
    </NavStateContext.Provider>
  );
}

export const useNavState = () => useContext(NavStateContext);

/** Hide an element while the desktop sidebar is collapsed to icons. */
export const HIDE_WHEN_COLLAPSED = 'md:group-data-[collapsed=true]/side:hidden';
