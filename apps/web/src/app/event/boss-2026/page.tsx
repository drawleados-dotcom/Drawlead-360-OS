import type { Metadata } from 'next';
import { MainPage } from '../../main-page';

export const metadata: Metadata = {
  title: 'BNI BOSS 2026 — Drawlead',
  robots: { index: false, follow: false },
};

/** Registration tablet for BNI BOSS 2026: the main-page form, in event mode. */
export default function BossTabletPage() {
  return <MainPage event="boss-2026" />;
}
