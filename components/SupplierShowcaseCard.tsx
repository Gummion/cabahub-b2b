import Link from 'next/link';
import { Star } from 'lucide-react';
import { TRUST } from '@/lib/catalog-shared';

export function SupplierShowcaseCard({ s }: { s: Record<string, any> }) {
  const t = TRUST[s.trust_level];
  const code = `F-${String(s.id).padStart(3, '0')}`;
  return (
    <Link href={`/fournisseurs/${s.id}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative h-24 bg-gradient-to-br from-brand-600 to-brand-700">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.cover && <img src={`/api/img/${s.cover}`} alt="" className="h-full w-full object-cover opacity-30 mix-blend-luminosity" />}
        <div className="absolute -bottom-6 left-4 grid h-14 w-14 place-items-center rounded-2xl bg-white text-lg font-extrabold text-brand-700 shadow ring-1 ring-slate-200">{code.slice(2)}</div>
      </div>
      <div className="p-4 pt-8">
        <div className="flex items-center justify-between gap-2">
          <b>Fournisseur {code}</b>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.trust_level === 'partenaire' ? 'bg-emerald-50 text-emerald-700' : s.trust_level === 'verifie' ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-800'}`}>✓ {t.short}</span>
        </div>
        <div className="text-xs text-ink-soft">{[s.kind === 'usine' ? 'Usine' : s.kind === 'negoce' ? 'Négoce' : 'Grossiste', s.city, s.country].filter(Boolean).join(' · ')}</div>
        {s.categories && <div className="mt-2 line-clamp-1 text-sm">{s.categories}</div>}
        <div className="mt-3 flex gap-4 text-xs tabular-nums text-ink-soft">
          <span><b className="text-ink">{s.products}</b> produit(s)</span>
          <span><b className="text-ink">{s.delivered}</b> livrée(s)</span>
          {s.rating && <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden /><b className="text-ink">{s.rating}</b></span>}
        </div>
      </div>
    </Link>
  );
}
