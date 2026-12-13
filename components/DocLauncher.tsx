'use client';

import { useState } from 'react';

type Doc = { label: string; href: string; hint?: string; csv?: boolean };

const today = () => new Date().toISOString().slice(0, 10);

/** Choix d’un élément (voyage, importateur…) et/ou d’une période, puis ouverture du document. */
export function DocLauncher({
  select,
  period,
  docs,
}: {
  select?: { label: string; options: { value: string; label: string }[] };
  period?: boolean;
  docs: Doc[];
}) {
  const [id, setId] = useState(select?.options[0]?.value ?? '');
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const build = (href: string) => {
    let u = href.replace('{id}', encodeURIComponent(id));
    if (period) u += (u.includes('?') ? '&' : '?') + `du=${from}&au=${to}`;
    return u;
  };
  const setYear = () => {
    setFrom(today().slice(0, 4) + '-01-01');
    setTo(today());
  };
  const setLastMonth = () => {
    const d = new Date();
    const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const last = new Date(d.getFullYear(), d.getMonth(), 0);
    const f = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    setFrom(f(first));
    setTo(f(last));
  };
  const disabled = !!select && !id;
  return (
    <div className="space-y-4">
      {(select || period) && (
        <div className="flex flex-wrap items-end gap-3">
          {select && (
            <label className="block min-w-64 flex-1">
              <span className="label">{select.label}</span>
              <select className="input" value={id} onChange={(e) => setId(e.target.value)}>
                {select.options.length === 0 && <option value="">Aucun pour le moment</option>}
                {select.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          )}
          {period && (
            <>
              <label className="block">
                <span className="label">Du</span>
                <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="block">
                <span className="label">Au</span>
                <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              <div className="flex gap-1 pb-1">
                <button type="button" onClick={setLastMonth} className="btn-ghost btn-sm">Mois dernier</button>
                <button type="button" onClick={setYear} className="btn-ghost btn-sm">Cette année</button>
              </div>
            </>
          )}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {docs.map((x) => (
          <a
            key={x.label}
            href={disabled ? undefined : build(x.href)}
            target={x.csv ? undefined : '_blank'}
            rel="noopener"
            aria-disabled={disabled}
            className={`flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200 transition hover:ring-brand-400 ${disabled ? 'pointer-events-none opacity-40' : ''}`}
          >
            <span className={`mt-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${x.csv ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>{x.csv ? 'EXCEL' : 'PDF'}</span>
            <span>
              <span className="block text-sm font-semibold">{x.label}</span>
              {x.hint && <span className="block text-xs text-ink-soft">{x.hint}</span>}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
