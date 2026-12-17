import Link from 'next/link';
import { Package, Truck } from 'lucide-react';
import { TRUST } from '@/lib/catalog-shared';
import { d, n } from '@/lib/format';

export type CardProduct = {
  slug: string;
  title: string;
  image?: number;
  category?: string;
  unit: string;
  perUnit: number;
  refQty?: number;
  minQty: number;
  delivery?: string | Date | null;
  trust?: string;
  open: boolean;
};

export function ProductCard({ p }: { p: CardProduct }) {
  const t = p.trust ? TRUST[p.trust] : null;
  return (
    <Link href={`/produits/${p.slug}`} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-[4/3] bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.image ? <img src={`/api/img/${p.image}`} alt={p.title} className="h-full w-full object-cover" loading="lazy" /> : <div className="grid h-full place-items-center text-slate-400"><Package className="h-10 w-10" strokeWidth={1.5} aria-hidden /></div>}
        {t && p.trust !== 'nouveau' && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 shadow sm:left-2 sm:top-2 sm:text-[11px]">✓ {t.short}</span>
        )}
        {!p.open && <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-1 text-center text-xs font-semibold text-white">Prochain départ bientôt</span>}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {p.category && <div className="line-clamp-1 text-[11px] font-medium text-brand-600 sm:text-xs">{p.category}</div>}
        <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-brand-700 sm:text-base">{p.title}</h3>
        <div className="mt-auto pt-3">
          {p.perUnit > 0 ? (
            <div>
              <span className="text-base font-extrabold tabular-nums text-ink sm:text-xl">{n(p.perUnit)} DA</span><span className="text-xs text-ink-soft sm:text-sm"> / {p.unit}</span>
              <div className="text-[11px] leading-tight text-ink-soft">tout compris, pour {p.refQty} {p.unit}</div>
            </div>
          ) : (
            <div className="text-sm text-ink-soft">Prix au prochain départ</div>
          )}
          <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-semibold sm:gap-1.5 sm:text-[11px]">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${p.delivery ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}><Truck className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden /> {p.delivery ? `Livré le ${d(p.delivery)}` : 'Prochain départ'}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Dès {p.minQty} {p.unit}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
