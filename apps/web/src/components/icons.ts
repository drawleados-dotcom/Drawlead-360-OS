import {
  TrendingUp,
  Megaphone,
  Boxes,
  Wallet,
  Users,
  LayoutDashboard,
  Building2,
  UsersRound,
  Shield,
  ScrollText,
  type LucideIcon,
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  TrendingUp,
  Megaphone,
  Boxes,
  Wallet,
  Users,
  LayoutDashboard,
  Building2,
  UsersRound,
  Shield,
  ScrollText,
};

export function iconFor(name: string): LucideIcon {
  return ICONS[name] ?? LayoutDashboard;
}
