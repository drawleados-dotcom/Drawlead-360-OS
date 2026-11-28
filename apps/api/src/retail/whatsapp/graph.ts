/**
 * Minimal client for the official Meta WhatsApp Business Cloud API (Graph API).
 * Only server code calls it; tokens never reach the browser.
 *   https://developers.facebook.com/docs/whatsapp/cloud-api
 */
const GRAPH = 'https://graph.facebook.com';
const version = () => process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
const TIMEOUT_MS = 15_000;

/** Meta error codes that are worth retrying (throttling / temporary outages). */
const RETRIABLE_CODES = new Set([1, 2, 4, 17, 80007, 130429, 131016, 131048, 131056, 133004]);

export class GraphError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number | null,
    readonly retriable: boolean,
  ) {
    super(message);
  }
}

async function call<T>(path: string, token: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${GRAPH}/${version()}/${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    throw new GraphError(`Could not reach WhatsApp (${(e as Error).message})`, 0, null, true);
  }
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const err = (json.error ?? {}) as { message?: string; code?: number; error_data?: { details?: string }; error_user_msg?: string };
    const code = typeof err.code === 'number' ? err.code : null;
    const msg = err.error_data?.details || err.error_user_msg || err.message || `WhatsApp API error ${res.status}`;
    throw new GraphError(msg, res.status, code, res.status >= 500 || res.status === 429 || (code != null && RETRIABLE_CODES.has(code)));
  }
  return json as T;
}

export interface PhoneInfo {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  quality_rating?: string;
}
export function phoneInfo(phoneNumberId: string, token: string) {
  return call<PhoneInfo>(`${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`, token);
}

export interface GraphTemplate {
  name: string;
  language: string;
  status: string;
  category: string;
  components?: { type: string; text?: string; format?: string }[];
}
export async function listTemplates(wabaId: string, token: string): Promise<GraphTemplate[]> {
  const out: GraphTemplate[] = [];
  let path: string | null = `${wabaId}/message_templates?fields=name,language,status,category,components&limit=100`;
  for (let page = 0; path && page < 10; page++) {
    const res: { data?: GraphTemplate[]; paging?: { next?: string; cursors?: { after?: string } } } = await call(path, token);
    out.push(...(res.data ?? []));
    const after = res.paging?.next ? res.paging.cursors?.after : undefined;
    path = after ? `${wabaId}/message_templates?fields=name,language,status,category,components&limit=100&after=${encodeURIComponent(after)}` : null;
  }
  return out;
}

export type OutgoingPayload =
  | { type: 'text'; text: string }
  | { type: 'template'; name: string; language: string; params: string[] };

/** Sends one message; returns the wamid. */
export async function sendMessage(phoneNumberId: string, token: string, to: string, p: OutgoingPayload): Promise<string> {
  const body =
    p.type === 'text'
      ? { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { body: p.text, preview_url: false } }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'template',
          template: {
            name: p.name,
            language: { code: p.language },
            ...(p.params.length ? { components: [{ type: 'body', parameters: p.params.map((text) => ({ type: 'text', text: text || '-' })) }] } : {}),
          },
        };
  const res = await call<{ messages?: { id: string }[] }>(`${phoneNumberId}/messages`, token, { method: 'POST', body });
  const id = res.messages?.[0]?.id;
  if (!id) throw new GraphError('WhatsApp did not return a message id', 200, null, true);
  return id;
}

/** Blue ticks for a customer's message (best effort). */
export function markRead(phoneNumberId: string, token: string, waMessageId: string) {
  return call(`${phoneNumberId}/messages`, token, { method: 'POST', body: { messaging_product: 'whatsapp', status: 'read', message_id: waMessageId } });
}

/** Downloads an incoming media file (image, document, voice note). */
export async function downloadMedia(mediaId: string, token: string): Promise<{ data: Buffer; mimeType: string }> {
  const meta = await call<{ url?: string; mime_type?: string }>(mediaId, token);
  if (!meta.url) throw new GraphError('Media is no longer available', 404, null, false);
  const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new GraphError(`Media download failed (${res.status})`, res.status, null, res.status >= 500);
  return { data: Buffer.from(await res.arrayBuffer()), mimeType: meta.mime_type || res.headers.get('content-type') || 'application/octet-stream' };
}

/** Number of {{n}} placeholders in a template body. */
export function bodyParamCount(t: GraphTemplate): { body: string | null; count: number } {
  const body = t.components?.find((c) => c.type === 'BODY')?.text ?? null;
  const matches = body?.match(/\{\{\s*\d+\s*\}\}/g) ?? [];
  return { body, count: new Set(matches.map((m) => m.replace(/\D/g, ''))).size };
}
