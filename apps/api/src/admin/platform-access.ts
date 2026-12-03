import { SetMetadata } from '@nestjs/common';
import { PlatformRole } from '@prisma/client';

/**
 * What platform staff may do in Super Admin. Every admin route needs one of
 * these; GET routes default to 'view', any other method defaults to 'catalog'
 * unless the route says otherwise with @PlatformCan(...).
 */
export const PLATFORM_CAPABILITIES = ['view', 'customers', 'customers.delete', 'catalog', 'billing', 'staff'] as const;
export type PlatformCapability = (typeof PLATFORM_CAPABILITIES)[number];

export const PLATFORM_ROLES: { key: PlatformRole; name: string; description: string; can: PlatformCapability[] }[] = [
  {
    key: 'OWNER',
    name: 'Owner',
    description: 'Everything, including managing platform staff.',
    can: ['view', 'customers', 'customers.delete', 'catalog', 'billing', 'staff'],
  },
  {
    key: 'ADMIN',
    name: 'Admin',
    description: 'Everything except managing platform staff.',
    can: ['view', 'customers', 'customers.delete', 'catalog', 'billing'],
  },
  {
    key: 'SUPPORT',
    name: 'Support',
    description: 'Sees everything; reviews signups and activates or suspends users and businesses.',
    can: ['view', 'customers'],
  },
  {
    key: 'BILLING',
    name: 'Billing',
    description: 'Sees everything; manages plans and subscriptions.',
    can: ['view', 'billing'],
  },
  { key: 'VIEWER', name: 'Viewer', description: 'Read-only access to every Super Admin screen.', can: ['view'] },
];

export function capabilitiesOf(role: PlatformRole): PlatformCapability[] {
  return PLATFORM_ROLES.find((r) => r.key === role)?.can ?? ['view'];
}

export const PLATFORM_CAN_KEY = 'platformCan';
/** The capability this admin route needs (overrides the method default). */
export const PlatformCan = (cap: PlatformCapability) => SetMetadata(PLATFORM_CAN_KEY, cap);
