'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * A customer's preview URL as text with a copy button. Not a link on purpose:
 * opening the keyed link in a tab would sign this browser into their workspace.
 * `copy` is what the button copies when it differs from the text shown (the full keyed link).
 * `short` shows only the link's path on one line; hover shows it in full, the button still copies it all.
 */
export function CopyUrl({ url, copy, short }: { url: string; copy?: string; short?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex max-w-full items-start gap-1.5">
      {short ? (
        <span title={url} className="truncate font-mono text-xs text-slate-700">
          {url.replace(/^https?:\/\/[^/]+/, '')}
        </span>
      ) : (
        <span className="break-all font-mono text-xs text-slate-700">{url}</span>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard?.writeText(copy ?? url).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        aria-label="Copy URL"
        title="Copy URL"
        className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}
