import { Prisma } from '@prisma/client';
import { appBaseUrl } from '../events/event-config';
import { slugify } from './slug';

/** 1 → "001"; past 999 it simply grows ("1000"). */
export function formatWorkspaceNo(n: number): string {
  return String(n).padStart(3, '0');
}

/** "https://app.drawlead.com/Boss/001/abc-builders" */
export function workspaceUrl(no: number, businessName: string): string {
  return `${appBaseUrl()}/Boss/${formatWorkspaceNo(no)}/${slugify(businessName)}`;
}

/**
 * Next registration number and its URL, inside the signup transaction. The
 * sequence is atomic, so concurrent signups never share a number; a rolled-back
 * signup leaves a gap, which is fine for a reference URL.
 */
export async function nextWorkspaceUrl(
  tx: Prisma.TransactionClient,
  businessName: string,
): Promise<{ workspaceNo: number; workspaceUrl: string }> {
  const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('workspace_url_seq') AS n`;
  const workspaceNo = Number(n);
  return { workspaceNo, workspaceUrl: workspaceUrl(workspaceNo, businessName) };
}
