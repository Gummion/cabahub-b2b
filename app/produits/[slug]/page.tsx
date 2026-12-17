import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Award, Clock, Flame, Hourglass, MapPin, Package, Plane, Truck } from 'lucide-react';
import { createProductRequest } from '@/app/actions/catalog';
import { productOrder } from '@/app/actions/orders';
import { Logo } from '@/components/brand';
import { BuyModes } from '@/components/BuyModes';
import { ProductCard } from '@/components/ProductCard';
import { ProductGallery } from '@/components/ProductGallery';
import { ProductOrderForm } from '@/components/ProductOrderForm';
import { TrackEvent } from '@/components/MetaPixel';
import { Flash } from '@/components/ui';
import { getUser, isAdmin } from '@/lib/auth';
import { catalogCards, PAY_METHODS, parseSpecs, PRODUCT_SELECT, productContext, publicSupplierFacts, quote, TRUST } from '@/lib/catalog';
import { one } from '@/lib/db';
import { d, n } from '@/lib/format';
import { WILAYAS } from '@/lib/wilayas';
import { breadcrumbLd, cleanTitle, clip, faqLd, JsonLd, SITE } from '@/lib/seo';

export const dynamic = 'force-dynamic';

async function load(slug: string, preview = false) {
  return one(`${PRODUCT_SELECT} WHERE p.slug = $1 AND (p.status IN ('published','archived') OR $2)`, [slug, preview]);
}

/** Ancienne adresse (titre modifié) : on retrouve le produit par son numéro final et on redirige définitivement. */
async function redirectOldSlug(slug: string) {
  const id = Number(slug.match(/-(\d+)$/)?.[1] ?? 0);
  if (!id) return;
  const r = await one(`SELECT slug FROM products WHERE id = $1 AND status IN ('published','archived')`, [id]);
  if (r && r.slug !== slug) permanentRedirect(`/produits/${r.slug}`);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await load((await params).slug);
  if (!p) return { title: 'Produit', robots: { index: false } };
  const name = cleanTitle(p.title);
  let price = '';
  try {
    const ctx = await productContext(p);
    if (ctx.calc) {
      const ref = Math.max(ctx.calc.moq, Math.min(10, ctx.calc.maxUnits || ctx.calc.moq));
      price = ` À partir de ${n(quote(ctx.calc, ref).perUnit)} DA / ${p.unit_label} livré en Algérie.`;
    }
  } catch {
    /* prix indisponible */
  }
  const title = clip(`${name} en gros, livré en Algérie`, 70);
  const description = clip(`${name}${p.category ? ` (${p.category})` : ''} : fournisseur vérifié par CabaHub, prix tout compris en dinars.${price} Fiche technique, commande sans compte, paiement en 2 fois.`, 160);
  return {
    title,
    description,
    alternates: { canonical: `/produits/${p.slug}` },
    robots: p.status === 'published' && p.supplier_validated ? undefined : { index: false },
    openGraph: { type: 'website', title: `${name} · CabaHub B2B`, description, url: `/produits/${p.slug}`, images: p.images?.[0] ? [`/api/img/${p.images[0]}`] : ['/mascotte.png'] },
  };
}

const Check = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <li className={`flex items-start gap-2 ${ok ? '' : 'text-ink-soft line-through decoration-slate-300'}`}>
    <span className={ok ? 'text-emerald-600' : 'text-slate-300'}>{ok ? '✓' : '–'}</span>
    <span>{children}</span>
  </li>
);

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  const admin = isAdmin(user);
  const p = await load(slug, admin);
  if (!p) await redirectOldSlug(slug);
  if (!p || (p.trust_level === 'bloque' && !admin)) notFound();
  const ctx = await productContext(p);
  const preview = p.status !== 'published' || !p.supplier_validated;
  const tiers = ctx.calc?.tiers?.length ? ctx.calc.tiers.filter((x) => x.min >= (ctx.calc?.moq ?? 1) || x === ctx.calc!.tiers![0]) : [];
  const variants = ((p.variants ?? []) as { name: string; values: string[] }[]).filter((v) => v.values?.length);
  const stats = (p.source_stats ?? {}) as Record<string, string>;
  const facts = publicSupplierFacts(ctx.supplier?.source_info);
  const certs = (p.certifications ?? '').split('\n').map((x: string) => x.trim()).filter(Boolean);
  const { trip, supplier, calc, open } = ctx;
  const delivery = 'deliveryDate' in ctx ? ctx.deliveryDate : null;
  const t = TRUST[supplier?.trust_level ?? 'nouveau'];
  const specs = parseSpecs(p.specs);
  const ref = calc ? Math.max(calc.moq, Math.min(10, calc.maxUnits || calc.moq)) : 0;
  const refQ = calc ? quote(calc, ref) : null;
  const related = (await catalogCards('p.id <> $1 AND (p.category = $2 OR p.supplier_id = $3)', [p.id, p.category ?? '', p.supplier_id ?? 0], 4));
  const imp = trip ? `CB-${String(trip.importer_id).padStart(3, '0')}` : 'CabaHub du trajet';
  const fid = supplier ? `F-${String(supplier.id).padStart(3, '0')}` : '';
  const faq: [string, string][] = [
                  ['Puis-je acheter moi-même au fournisseur ?', 'Oui. Choisissez « J’achète moi-même depuis l’Algérie » en commandant. Après confirmation, CabaHub vous donne les coordonnées du fournisseur : vous le payez directement (carte internationale, virement), il livre l’importateur CabaHub en Chine, et nous ramenons la marchandise. Vous ne payez à CabaHub que le transport et le service, à la remise.'],
                  [`Pourquoi un acompte de ${calc?.pricing.advancePct ?? 70} % ?`, 'L’importateur achète en Chine avec sa propre carte : votre acompte lui permet de payer le fournisseur. Vous le versez directement à l’importateur, jamais à CabaHub, et le reçu reste enregistré sur votre commande. Le solde se paie à la livraison.'],
                  ['Je ne sais pas négocier ou payer un fournisseur chinois', 'Choisissez « CabaHub achète pour moi » : nous nous occupons de tout. Si vous achetez vous-même, demandez notre aide depuis votre commande : nous négocions, traduisons et vérifions la facture pour vous.'],
                  ['Et si le produit n’est pas conforme ou indisponible ?', 'L’importateur envoie photos et ticket avant de ramener la marchandise. S’il manque quelque chose, vous choisissez : remplacement ou remboursement de la marchandise non achetée.'],
                  ['Le prix peut-il changer ?', `Le prix est figé à la commande. Seul le transport suit le poids réel pesé au départ : si l’écart dépasse votre estimation, il vous est demandé d’accepter avant tout changement.`],
                  ['Est-ce légal ?', 'Oui : les importateurs CabaHub exercent sous le statut de micro-importateur (auto-entrepreneur). CabaHub génère les documents d’achat, de déclaration et de remise.'],
                  ['Comment suivre ma commande ?', 'Avec le lien de suivi reçu après la commande, ou dans votre espace client : achat, pesée, voyage, arrivée, remise.'],
  ];
  const name = cleanTitle(p.title);
  const offerPrice = refQ ? refQ.perUnit : 0;
  const productLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description: clip(String(p.description ?? name), 500),
    image: ((p.images ?? []) as number[]).slice(0, 5).map((i) => `${SITE}/api/img/${i}`),
    sku: `P-${p.id}`,
    category: p.category ?? undefined,
    brand: { '@type': 'Brand', name: 'CabaHub B2B' },
    ...(offerPrice
      ? {
          offers: {
            '@type': 'Offer',
            url: `${SITE}/produits/${p.slug}`,
            priceCurrency: 'DZD',
            price: offerPrice,
            availability: open ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@id': `${SITE}/#organisation` },
            eligibleQuantity: { '@type': 'QuantitativeValue', minValue: calc?.moq ?? 1, unitText: p.unit_label },
            areaServed: { '@type': 'Country', name: 'Algérie' },
          },
        }
      : {}),
  };
  const defaults = user?.role === 'client' ? { name: user.full_name || user.company, phone: (user.phone ?? '').replace('+213', '0'), wilaya: user.wilaya ?? undefined } : undefined;

  return (
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0">
      {!preview && (
        <>
          <JsonLd data={productLd} />
          <JsonLd data={breadcrumbLd([['Accueil', '/'], ['Produits', '/produits'], ...(p.category ? [[p.category, `/produits?categorie=${encodeURIComponent(p.category)}`] as [string, string]] : []), [name, `/produits/${p.slug}`]])} />
          <JsonLd data={faqLd(faq)} />
        </>
      )}
      {!preview && (
        <TrackEvent
          name="ViewContent"
          params={{ content_ids: [`P-${p.id}`], content_type: 'product', content_name: p.title, content_category: p.category ?? undefined, value: calc ? Math.round(quote(calc, ref).t.total) : undefined, currency: 'DZD' }}
        />
      )}
      {preview && admin && (
        <div className="bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-white">
          Aperçu administrateur : {p.status !== 'published' ? 'produit en brouillon' : 'fournisseur à valider'}, invisible pour les clients.{' '}
          <Link href={`/admin/produits/${p.id}`} className="underline">Modifier le produit</Link>
          {!p.supplier_validated && p.supplier_id && <> · <Link href={`/admin/fournisseurs/${p.supplier_id}`} className="underline">Valider le fournisseur</Link></>}
        </div>
      )}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/"><Logo className="h-10" /></Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/produits" className="btn-ghost">Tous les produits</Link>
            <Link href="/demander" className="btn-ghost hidden sm:inline-flex">Envoyer un lien</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 lg:py-10">
        <nav className="mb-4 text-xs text-ink-soft"><Link href="/produits" className="hover:underline">Produits</Link>{p.category && <> › {p.category}</>}</nav>
        <div className="grid gap-8 lg:grid-cols-[1fr_440px] lg:items-start">
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:col-start-1 lg:row-start-1">
              <div>
                <ProductGallery images={p.images ?? []} title={p.title} />
                {p.video_url && (
                  <video controls preload="metadata" playsInline className="mt-3 w-full rounded-xl bg-black ring-1 ring-slate-200" src={`/api/produits/${p.id}/video`} poster={p.images?.[0] ? `/api/img/${p.images[0]}` : undefined} />
                )}
              </div>
              <div>
                {p.category && <div className="text-sm font-medium text-brand-600">{p.category}</div>}
                <h1 className="mt-1 text-2xl font-extrabold leading-tight sm:text-3xl">{p.title}</h1>
                {refQ && (
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-brand-600">{n(refQ.perUnit)} DA</span>
                    <span className="text-ink-soft"> / {p.unit_label}</span>
                    <div className="text-xs text-ink-soft">Tout compris, livré en Algérie, pour {ref} {p.unit_label}. Le prix exact se calcule selon votre quantité.{p.price_checked_at ? ` Prix fournisseur vérifié le ${d(p.price_checked_at)}.` : ''}</div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                  {delivery && <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-emerald-800 ring-1 ring-emerald-200"><Truck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Livré en Algérie le {d(delivery)}</span>}
                  {supplier && <span className="rounded-full bg-brand-50 px-3 py-1 text-brand-700 ring-1 ring-brand-200">✓ {t.short}</span>}
                  {calc && <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 ring-1 ring-slate-200">Dès {calc.moq} {p.unit_label}</span>}
                  {stats['Ventes'] && <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-orange-800 ring-1 ring-orange-200"><Flame className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> {stats['Ventes']}</span>}
                  {stats['Note du produit'] && <span className="rounded-full bg-yellow-50 px-3 py-1 text-yellow-800 ring-1 ring-yellow-200">★ {stats['Note du produit']}{stats['Avis'] ? ` (${stats['Avis']} avis)` : ''}</span>}
                </div>
                {tiers.length > 1 && calc && (
                  <div className="mt-4 overflow-hidden rounded-xl ring-1 ring-slate-200">
                    <div className="bg-slate-100 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">Plus vous commandez, moins vous payez</div>
                    <div className="grid grid-cols-2 divide-x divide-slate-200 bg-white sm:grid-cols-3">
                      {tiers.slice(0, 6).map((x) => {
                        const qq = Math.max(x.min, calc.moq);
                        return (
                          <div key={x.min} className="px-3 py-2">
                            <div className="text-xs text-ink-soft">dès {n(qq)} {p.unit_label}</div>
                            <div className="font-bold text-brand-700">{n(quote(calc, qq).perUnit)} DA<span className="text-xs font-normal text-ink-soft">/{p.unit_label}</span></div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {variants.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {variants.map((v) => (
                      <div key={v.name}>
                        <div className="text-xs font-semibold text-ink-soft">{v.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1.5">{v.values.map((x) => <span key={x} className="rounded-lg bg-white px-2.5 py-1 text-xs ring-1 ring-slate-200">{x}</span>)}</div>
                      </div>
                    ))}
                  </div>
                )}
                {trip && open && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                    <Hourglass className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                    <span>Commandes ouvertes jusqu’au <b>{d(trip.order_deadline)}</b> · plus que <b>{calc?.maxUnits} {p.unit_label}</b> sur ce départ.</span>
                  </p>
                )}
                {!trip && open && ctx.route && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-200">
                    <Plane className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                    <span>Livré par le prochain départ {ctx.route.origin_city} → {ctx.route.dest_city}. CabaHub vous confirme la date sur WhatsApp.</span>
                  </p>
                )}
                {p.show_source && p.source_url && <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="link mt-3 inline-block text-sm">Voir la fiche d’origine</a>}
              </div>
            </div>

          <aside id="commander" className="scroll-mt-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <div className="card p-5 shadow-lg ring-2 ring-brand-500/20 sm:p-6">
              <h2 className="text-xl font-bold">Commander</h2>
              <div className="mt-3"><Flash sp={sp} /></div>
              {open && calc ? (
                <ProductOrderForm
                  action={productOrder}
                  productId={p.id}
                  calc={calc}
                  wilayas={WILAYAS}
                  deadline={trip ? `le ${d(trip.order_deadline)}` : 'la date que CabaHub vous confirme'}
                  deliveryDate={delivery ? `le ${d(delivery)}` : 'à l’arrivée du prochain départ'}
                  defaults={defaults}
                  initialQty={ref}
                  variants={variants}
                />
              ) : (
                <div>
                  <p className="muted">{ctx.reason || 'Ce produit n’est pas disponible pour le moment.'} Laissez votre numéro : nous vous prévenons sur WhatsApp dès le prochain départ.</p>
                  <form action={createProductRequest} className="mt-4 space-y-3">
                    <input type="hidden" name="title" value={`Prévenir : ${p.title}`} />
                    <input type="hidden" name="url" value="" />
                    <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
                    <input name="name" required className="input" placeholder="Nom et prénom" />
                    <input name="phone" required type="tel" className="input" placeholder="Téléphone WhatsApp" />
                    <input name="quantity" className="input" placeholder={`Quantité souhaitée (${p.unit_label})`} />
                    <button className="btn-primary w-full">Me prévenir</button>
                  </form>
                </div>
              )}
            </div>
          </aside>

          <div className="space-y-6 lg:col-start-1 lg:row-start-2">
            <section className="card p-6" id="comment-acheter">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="h2">Deux façons d’acheter ce produit</h2>
                <Link href="/comment-acheter" className="text-sm font-semibold text-brand-700 underline">Tout comprendre en 2 minutes</Link>
              </div>
              <div className="mt-4"><BuyModes advancePct={calc?.pricing.advancePct ?? 70} /></div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <div className="card p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Le fournisseur</div>
                <div className="mt-1 flex items-center gap-2"><b>{fid || 'À confirmer'}</b>{supplier?.city && <span className="muted">· {supplier.city}, {supplier.country}</span>}</div>
                <div className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${t.tone === 'green' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : t.tone === 'blue' ? 'bg-brand-50 text-brand-700 ring-brand-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>{t.label}</div>
                <p className="mt-2 text-sm text-ink-soft">{t.desc}</p>
                {supplier && (
                  <ul className="mt-3 space-y-1 text-sm">
                    <Check ok={supplier.license_checked}>Licence d’entreprise vérifiée</Check>
                    <Check ok={supplier.docs_proforma || supplier.docs_invoice}>Facture et documents pour la douane</Check>
                    <Check ok={supplier.docs_lab}>Analyses de laboratoire fournies</Check>
                    <Check ok={supplier.custom_labels}>Emballage et étiquetage soignés</Check>
                    <Check ok={supplier.hotel_delivery}>Livraison directe à l’importateur{supplier.hotel_delivery_days ? ` en ${supplier.hotel_delivery_days} jours` : ''}</Check>
                  </ul>
                )}
                {ctx.stats && (ctx.stats.delivered > 0 || ctx.stats.rating) && (
                  <p className="mt-3 text-sm"><b>{ctx.stats.delivered}</b> commande(s) livrée(s) via CabaHub{ctx.stats.rating ? <> · note <b>{ctx.stats.rating} / 5</b></> : null}</p>
                )}
                {facts.length > 0 && (
                  <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs">
                    {facts.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3"><dt className="text-ink-soft">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
                    ))}
                  </dl>
                )}
                {supplier?.public_note && <blockquote className="mt-3 rounded-lg bg-slate-50 p-3 text-sm italic">« {supplier.public_note} » <span className="not-italic text-ink-soft">L’équipe CabaHub</span></blockquote>}
              </div>
              <div className="card p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Qui fait quoi</div>
                <ul className="mt-2 space-y-3 text-sm">
                  <li><b>Vous</b> : vous commandez, payez la marchandise avant l’achat, puis le transport à la remise.</li>
                  <li><b>CabaHub</b> : choisit et évalue le fournisseur, fixe les prix, vous confirme la commande, suit chaque étape et garde les preuves.</li>
                  <li><b>L’importateur {imp}</b>{trip?.importer_verified ? ' (identité vérifiée)' : ''}{trip?.importer_rating ? `, noté ${trip.importer_rating}/5` : ''} : paie le fournisseur, contrôle, ramène et vous remet la commande.</li>
                  <li><b>Le fournisseur {fid}</b> : prépare la marchandise et la livre à l’importateur en Chine.</li>
                </ul>
                {supplier && (supplier.payment_methods as string[]).length > 0 && (
                  <p className="mt-3 text-xs text-ink-soft">Paiement du fournisseur par l’importateur : {(supplier.payment_methods as string[]).map((m) => PAY_METHODS[m] ?? m).join(', ')}.</p>
                )}
              </div>
            </section>

            {(p.lead_time || p.ship_from || p.pack_info || certs.length > 0) && (
              <section className="card grid gap-4 p-6 sm:grid-cols-2">
                {[
                  [Clock, 'Préparation chez le fournisseur', p.lead_time],
                  [MapPin, 'Expédié depuis', p.ship_from],
                  [Package, 'Colis d’une unité', p.pack_info],
                ].filter((x) => x[2]).map(([Icon, k, v]) => {
                  const MetaIcon = Icon as typeof Clock;
                  return (
                    <div key={k as string} className="flex gap-3"><span className="mt-0.5 text-brand-600" aria-hidden><MetaIcon className="h-5 w-5" strokeWidth={1.85} /></span><div><div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{k as string}</div><div className="text-sm font-medium">{v as string}</div></div></div>
                  );
                })}
                {certs.length > 0 && (
                  <div className="flex gap-3 sm:col-span-2"><span className="mt-0.5 text-brand-600" aria-hidden><Award className="h-5 w-5" strokeWidth={1.85} /></span><div><div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Certificats et conformité</div><ul className="text-sm font-medium">{certs.map((c: string) => <li key={c}>{c}</li>)}</ul></div></div>
                )}
              </section>
            )}

            {(p.description || specs.length > 0) && (
              <section className="card p-6">
                <h2 className="h2">Le produit</h2>
                {p.description && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{p.description}</p>}
                {specs.length > 0 && (
                  <dl className="mt-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                    {specs.map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[40%_1fr] gap-3 px-4 py-2 text-sm"><dt className="text-ink-soft">{k}</dt><dd className="font-medium">{v}</dd></div>
                    ))}
                  </dl>
                )}
              </section>
            )}

            <section className="card p-6">
              <h2 className="h2">Vos questions</h2>
              <div className="mt-3 divide-y divide-slate-200">
                {faq.map(([q, a]) => (
                  <details key={q} className="group py-3">
                    <summary className="cursor-pointer list-none font-semibold"><span className="mr-2 text-brand-600 group-open:hidden">+</span><span className="mr-2 hidden text-brand-600 group-open:inline">−</span>{q}</summary>
                    <p className="muted mt-2">{a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>

        </div>

        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="h2">Vous aimerez aussi</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{related.map((r) => <ProductCard key={r.slug} p={r} />)}</div>
          </section>
        )}
      </main>

      {open && refQ && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:hidden">
          <a href="#commander" className="btn-primary w-full py-3.5 text-base">Commander · dès {n(refQ.perUnit)} DA/{p.unit_label}</a>
        </div>
      )}
    </div>
  );
}
