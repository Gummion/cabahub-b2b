'use client';

import { useState } from 'react';

/** Texte prêt à copier (message fournisseur, adresse). */
export function CopyBox({ label, text, rows = 8 }: { label: string; text: string; rows?: number }) {
  const [ok, setOk] = useState(false);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</span>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setOk(true);
              setTimeout(() => setOk(false), 2000);
            } catch {
              setOk(false);
            }
          }}
          className="btn-secondary btn-sm"
        >
          {ok ? 'Copié ✓' : 'Copier'}
        </button>
      </div>
      <textarea readOnly value={text} rows={rows} className="input font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
    </div>
  );
}
