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
  Globe,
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
  Globe,
};

export function iconFor(name: string): LucideIcon {
  return ICONS[name] ?? LayoutDashboard;
}
