import Link from 'next/link';
import { Ban, Banknote, CheckCircle2, Handshake, Lock, MapPin } from 'lucide-react';
import { TrackEvent } from '@/components/MetaPixel';
import { guestOrder } from '@/app/actions/orders';
import { Logo } from '@/components/brand';
import { GuestOrderForm } from '@/components/GuestOrderForm';
import { Badge, Flash } from '@/components/ui';
import { getUser } from '@/lib/auth';
import { d, kg, n } from '@/lib/format';
import { getSettings, resolvePricing } from '@/lib/pricing';
import { tripsWhere } from '@/lib/queries';
import { tripState } from '@/lib/tripStatus';
import { one } from '@/lib/db';
import { WILAYAS } from '@/lib/wilayas';
import { ProductCard } from '@/components/ProductCard';
import { catalogCards } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

async function loadTrip(id: string) {
  const tid = /^\d+$/.test(id) ? Number(id) : 0;
  const [t] = tid ? await tripsWhere('t.id = $1', [tid]) : [];
  return t ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const t = await loadTrip((await params).id);
  if (!t) return { title: 'Voyage' };
  const title = `Colis ${t.origin_city} → ${t.dest_city}, dépôt avant le ${d(t.order_deadline)}`;
  return {
    title,
    alternates: { canonical: `/voyages/${t.id}` },
    description: `Réservez vos kilos ou faites acheter vos articles sur ce voyage ${t.origin_city} → ${t.dest_city}. Prix fixe, sans compte, paiement à la remise.`,
    openGraph: { title: `${title} · CabaHub`, images: ['/mascotte.png'] },
  };
}

export default async function TripLanding({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [t, user, settings] = await Promise.all([loadTrip(id), getUser(), getSettings()]);
  const left = t ? Math.max(0, Number(t.capacity_kg) - Number(t.reserved_kg)) : 0;
  const open = !!t && tripState(t).bookable;
  const pricing = t ? await resolvePricing({ routeId: t.route_id, importerId: t.importer_id, clientId: null, settings }) : null;
  const perKg = pricing ? Math.round(pricing.importerRateDa * (1 + pricing.marginPct / 100)) : 0;
  let buyLeft = 0;
  if (t && t.accepts_buy) {
    const imp = await one('SELECT purchase_cap_eur FROM users WHERE id = $1', [t.importer_id]);
    const used = await one(
      `SELECT COALESCE(SUM(goods_est_foreign),0) AS s FROM orders WHERE trip_id = $1 AND type = 'buy_advance' AND status <> 'cancelled'`,
      [t.id],
    );
    buyLeft = Math.max(0, Math.min(Number(t.buy_budget_eur ?? 0), Number(imp?.purchase_cap_eur ?? 0)) - Number(used?.s ?? 0));
  }
  const tripProducts = t ? await catalogCards('p.trip_id = $1', [t.id], 8) : [];
  const pct = t ? Math.min(100, (Number(t.reserved_kg) / Number(t.capacity_kg)) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0">
      {t && <TrackEvent name="ViewContent" params={{ content_ids: [`V-${t.id}`], content_type: 'product', content_name: `Voyage ${t.origin_city} → ${t.dest_city}`, content_category: `Voyage ${t.origin_city} → ${t.dest_city}`, currency: 'DZD', value: perKg }} />}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/"><Logo className="h-10" /></Link>
          <div className="text-right text-xs leading-tight text-ink-soft">
            <div className="font-semibold text-ink">Prix fixe · Paiement à la remise</div>
            <div>Importateurs vérifiés par CabaHub</div>
          </div>
        </div>
      </header>

      {!t || !open || !pricing ? (
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="card p-8">
            <h1 className="h1">Ce voyage n’accepte plus de commandes</h1>
            <p className="muted mt-2">Il est complet, terminé ou pas encore publié. D’autres voyages partent bientôt.</p>
            <Link href="/voyages" className="btn-primary mt-6">Voir les prochains voyages</Link>
          </div>
        </main>
      ) : (
        <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_440px] lg:items-start lg:py-10">
            <section className="bg-brand-hero overflow-hidden rounded-2xl p-6 text-white shadow-lg sm:p-8 lg:col-start-1 lg:row-start-1">
              <div className="text-sm font-medium text-white/80">Voyage CabaHub · Importateur CB-{String(t.importer_id).padStart(3, '0')}</div>
              <h1 className="h-display mt-2 text-3xl text-white sm:text-4xl">
                {t.origin_city} → {t.dest_city}
              </h1>
              <p className="mt-2 text-white/90">
                Colis à déposer à {t.origin_city} avant le <b>{d(t.order_deadline)}</b> · arrivée estimée en Algérie le <b>{d(t.arrive_date)}</b>
              </p>
              <p className="mt-1 text-xs text-white/70">Voyage de l’importateur : départ d’Algérie le {d(t.depart_date)}{t.handover_place ? ` · remise : ${t.handover_place}` : ''}</p>
              <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3">
                <div>
                  <div className="text-4xl font-extrabold tabular-nums">{n(perKg)} DA</div>
                  <div className="text-sm text-white/80">par kg, tout compris</div>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-sm">
                  {open ? <><CheckCircle2 className="h-4 w-4 text-emerald-300" strokeWidth={2} aria-hidden /> Réservable jusqu’au <b>{d(t.order_deadline)}</b></> : <><Ban className="h-4 w-4 text-red-300" strokeWidth={2} aria-hidden /> {tripState(t).label}</>}
                </div>
                <div className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink">Transport : 0 DA à payer aujourd’hui · tout à la remise</div>
              </div>
              <div className="mt-5">
                <div className="flex justify-between text-sm text-white/85">
                  <span>Plus que <b>{kg(left)}</b> disponibles</span>
                  <span>sur {kg(t.capacity_kg)}</span>
                </div>
                <div className="mt-1.5 h-2.5 rounded-full bg-white/20">
                  <div className="h-2.5 rounded-full bg-white" style={{ width: `${Math.max(pct, 4)}%` }} />
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {t.accepts_transport && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Transport de colis</span>}
                {t.accepts_buy && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Achat pour vous</span>}
                {t.importer_verified && <span className="rounded-full bg-emerald-400/90 px-3 py-1 text-xs font-semibold text-emerald-950">✓ Importateur vérifié</span>}
                {t.importer_rating && <span className="rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-amber-950">★ {t.importer_rating}</span>}
              </div>
            </section>

          <aside id="commander" className="scroll-mt-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <div className="card p-5 shadow-lg ring-2 ring-brand-500/20 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold">Commander sur ce voyage</h2>
                <Badge tone="green">Sans compte</Badge>
              </div>
              <Flash sp={sp} />
              {user && user.role === 'client' && (
                <p className="mb-4 rounded-lg bg-brand-50 p-3 text-sm">
                  Vous êtes connecté. Pour une commande détaillée (plusieurs articles), utilisez{' '}
                  <Link className="link" href={`/client/commandes/nouvelle?voyage=${t.id}`}>le formulaire complet</Link>.
                </p>
              )}
              <GuestOrderForm
                action={guestOrder}
                tripId={t.id}
                pricing={pricing}
                currency={t.currency}
                leftKg={left}
                acceptsTransport={t.accepts_transport}
                acceptsBuy={t.accepts_buy}
                buyLeft={buyLeft}
                wilayas={WILAYAS}
              />
            </div>
          </aside>

          <div className="space-y-6 lg:col-start-1 lg:row-start-2">
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [Banknote, 'Prix fixé par CabaHub', 'Pas de négociation'],
                [Handshake, 'Paiement à la remise', 'Pour le transport'],
                [Lock, 'Contacts protégés', 'CabaHub suit tout'],
                [MapPin, 'Suivi en direct', 'Étape par étape'],
              ].map(([Icon, a, b]) => {
                const ItemIcon = Icon as typeof Banknote;
                return (
                  <div key={a as string} className="card p-4 text-center">
                    <div className="mx-auto flex justify-center text-brand-600" aria-hidden><ItemIcon className="h-6 w-6" strokeWidth={1.85} /></div>
                    <div className="mt-1 text-sm font-semibold">{a as string}</div>
                    <div className="text-xs text-ink-soft">{b as string}</div>
                  </div>
                );
              })}
            </section>

            {tripProducts.length > 0 && (
              <section className="card p-6">
                <h2 className="h2">Produits déjà sélectionnés sur ce départ</h2>
                <p className="muted mt-1">Prix tout compris, fournisseur vérifié par CabaHub : commandez-les en 1 clic.</p>
                <div className="mt-4 grid grid-cols-2 gap-3">{tripProducts.map((c) => <ProductCard key={c.slug} p={c} />)}</div>
              </section>
            )}

            <section className="card p-6">
              <h2 className="h2">Comment ça marche</h2>
              <ol className="mt-4 space-y-4">
                {[
                  ['Vous remplissez le formulaire', 'Sans compte. Le prix est calculé tout de suite et figé.'],
                  ['CabaHub vous appelle pour confirmer', 'Nous vérifions votre commande et la transmettons à l’importateur.'],
                  ['L’importateur ramène vos colis', 'Vous suivez chaque étape : achat, pesée, voyage, arrivée.'],
                  ['Vous récupérez et payez', 'Remise contre un code à 4 chiffres. Aucun argent ne passe par le site.'],
                ].map(([a, b], i) => (
                  <li key={a} className="flex gap-4">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                    <div>
                      <div className="font-semibold">{a}</div>
                      <div className="muted">{b}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="card p-6">
              <h2 className="h2">Questions fréquentes</h2>
              <div className="mt-3 divide-y divide-slate-200">
                {[
                  ['Dois-je créer un compte ?', 'Non. Vous commandez avec votre nom, votre téléphone et votre wilaya. Après la commande, vous pouvez choisir un mot de passe pour la suivre.'],
                  ['Et si le poids réel est différent ?', 'L’importateur pèse vos colis et envoie la photo de la balance. Si le poids dépasse votre estimation, vous devez l’accepter avant que le prix change.'],
                  ['Comment se passe l’achat pour moi ?', `Avant l’achat, vous versez à l’importateur un acompte de ${pricing.advancePct ?? 70} % du total (articles au taux CabaHub : 1 ${t.currency} = ${n(pricing.rateDa)} DA, frais sur place, commission, transport et service). Il imprime et cachète un bon de commande généré par CabaHub, achète, puis envoie le ticket de caisse. Le solde de ${100 - (pricing.advancePct ?? 70)} % se paie à la remise.`],
                  ['Qui est l’importateur ?', 'Un voyageur dont CabaHub vérifie l’identité. Ses coordonnées restent masquées : CabaHub suit chaque échange.'],
                ].map(([q, a]) => (
                  <details key={q} className="group py-3">
                    <summary className="cursor-pointer list-none font-semibold">
                      <span className="mr-2 text-brand-600 group-open:hidden">+</span>
                      <span className="mr-2 hidden text-brand-600 group-open:inline">−</span>
                      {q}
                    </summary>
                    <p className="muted mt-2">{a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>

        </main>
      )}

      {t && open && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:hidden">
          <a href="#commander" className="btn-primary w-full py-3.5 text-base">Commander · {n(perKg)} DA/kg</a>
        </div>
      )}
    </div>
  );
}
