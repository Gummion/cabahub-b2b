import { DecisionButton } from '@/components/DecisionButton';
import Link from 'next/link';
import { CreditCard, MessageSquare, Paperclip } from 'lucide-react';
import { convertToCabahubBuy } from '@/app/actions/help';
import { HelpBox } from '@/components/HelpBox';
import { SelfBuyKit } from '@/components/SelfBuyKit';
import { notFound, redirect } from 'next/navigation';
import {
  acceptOrder, adminOrderUpdate, advanceOrder, approveChange, cancelOrder, confirmPayment, rateOrder,
  confirmGuestOrder, refuseOrder, reportProblem, requestContact, sendMessage, sendProof, toggleItem, uploadMandate,
} from '@/app/actions/orders';
import { ChatAutoRefresh, ChatComposer } from '@/components/Chat';
import { rateSupplier } from '@/app/actions/catalog';
import { PAY_METHODS, TRUST } from '@/lib/catalog-shared';
import { SITE_URL, waLink } from '@/lib/site';
import { Alert, Badge, Flash, Section, StatusBadge } from '@/components/ui';
import { alias, isAdmin, requireUser } from '@/lib/auth';
import { one, qp } from '@/lib/db';
import { d, da, dt, kg, n, ORDER_STATUS, ORDER_TYPES, PAY_STATUS } from '@/lib/format';
import { canView, loadOrder, nextStatus, STEP_HELP, steps } from '@/lib/orders';
import { orderTotals } from '@/lib/pricing';

export const metadata = { title: 'Commande' };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const u = await requireUser();
  if (!/^\d+$/.test(id)) notFound();
  const o = await loadOrder((Number(id) || 0));
  if (!o) notFound();
  if (!(await canView(u, o))) redirect('/espace');
  const admin = isAdmin(u);
  const isClient = u.id === o.client_id;
  const isImporter = u.id === o.importer_id;
  const [items, events, payments, messages, files, contactReq, myTrips] = await Promise.all([
    qp('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [o.id]),
    qp(`SELECT e.*, f.name AS file_name, f.mime AS file_mime, us.role AS actor_role, us.id AS actor_uid FROM order_events e
        LEFT JOIN files f ON f.id = e.file_id LEFT JOIN users us ON us.id = e.actor_id WHERE e.order_id = $1 ORDER BY e.created_at`, [o.id]),
    qp('SELECT p.*, f.name AS file_name FROM payments p LEFT JOIN files f ON f.id = p.proof_file WHERE p.order_id = $1 ORDER BY p.kind DESC', [o.id]),
    qp(`SELECT m.*, us.role AS sender_role, f.name AS file_name FROM messages m JOIN users us ON us.id = m.sender_id
        LEFT JOIN files f ON f.id = m.file_id WHERE m.order_id = $1 ORDER BY m.created_at`, [o.id]),
    qp(`SELECT id, name, mime, kind, created_at FROM files WHERE order_id = $1 AND kind = 'piece_commande' ORDER BY id`, [o.id]),
    qp(`SELECT * FROM contact_requests WHERE order_id = $1 ORDER BY id DESC LIMIT 1`, [o.id]),
    u.role === 'importer' || admin
      ? qp(`SELECT t.*, u.company FROM trips t JOIN users u ON u.id = t.importer_id WHERE t.route_id = $1 AND t.status IN ('published','full') ${admin ? '' : 'AND t.importer_id = $2'} ORDER BY t.depart_date`, admin ? [o.route_id] : [o.route_id, u.id])
      : Promise.resolve([]),
  ]);
  if (!u.__viewAs) await qp('UPDATE messages SET read_at = now() WHERE order_id = $1 AND sender_id <> $2 AND read_at IS NULL', [o.id, u.id]);
  const t = orderTotals(o);
  const nxt = nextStatus(o);
  const isBuy = o.type !== 'transport';
  // Pour un produit du catalogue, le fournisseur est choisi par CabaHub : ses coordonnées restent cachées au client.
  // Achat par le client lui-même (produit du catalogue) : il reçoit le fournisseur une fois la commande confirmée par CabaHub et acceptée.
  const selfBuyOpen = o.type === 'buy_paid' && !!o.product_id && !['open', 'cancelled'].includes(o.status);
  const supplierVisible = admin || (isClient && (!o.product_id || selfBuyOpen)) || (isImporter && o.status !== 'open');
  const supplier = o.supplier_id ? await one('SELECT * FROM suppliers WHERE id = $1', [o.supplier_id]) : null;
  const product = o.product_id ? await one('SELECT slug, title, source_url FROM products WHERE id = $1', [o.product_id]) : null;
  const selfBuy = o.type === 'buy_paid' && !!o.product_id;
  const [helpReqs, tripRow] = await Promise.all([
    o.product_id || o.type !== 'transport' ? qp('SELECT id, kind, status, admin_note, created_at FROM help_requests WHERE order_id = $1 ORDER BY created_at DESC', [o.id]) : Promise.resolve([]),
    o.trip_id ? one('SELECT china_address FROM trips WHERE id = $1', [o.trip_id]) : Promise.resolve(null),
  ]);
  const optionText = ((items[0]?.details as string | undefined) ?? '').split(' · ').filter((x) => x && !/^Unité|produit catalogue/.test(x)).join(', ');
  const fileNames = files.map((f) => String(f.name).toLowerCase()).join(' ');
  const myRating = supplier ? await one('SELECT id FROM supplier_ratings WHERE order_id = $1 AND user_id = $2', [o.id, u.id]) : null;
  const canRate = !!supplier && !myRating && (admin || o.importer_id === u.id) && ['purchased', 'in_transit', 'arrived', 'delivered', 'completed'].includes(o.status);
  const mandate = isBuy && o.mandate_file ? await one('SELECT id, name FROM files WHERE id = $1', [o.mandate_file]) : null;
  const waText = `Bonjour ${o.guest_name ?? o.client_company}, ici l’équipe CabaHub. Nous avons bien reçu votre commande ${o.number} (${o.origin_city} → ${o.dest_city}, ${n(o.est_weight_kg)} kg, total estimé ${n(t.total)} DA). Pouvez-vous nous la confirmer ? Suivi : ${SITE_URL}/suivi/${o.public_token} (ou sur ${SITE_URL}/suivi avec le code ${o.number} et votre téléphone)`;
  const wa = admin ? waLink(o.client_phone, waText) : null;
  const flow = steps(o.type);
  const reached = new Set(events.map((e) => e.status).filter(Boolean));
  const curIdx = flow.indexOf(o.status);
  const showContacts = admin || o.contact_shared;
  const canAct = admin || isImporter;
  const who = (role: string, uid: number) =>
    role === 'admin' || role === 'superadmin' ? 'CabaHub' : uid === u.id ? 'Vous' : role === 'importer' ? 'Importateur' : 'Client';
  const fileLink = (fid: number, name: string) => (
    <a href={`/api/files/${fid}`} target="_blank" className="link text-xs">{name}</a>
  );

  const cancelEvent = o.status === 'cancelled' ? [...events].reverse().find((e) => e.status === 'cancelled') : null;
  const paidSomething = payments.some((p) => ['confirmed', 'proof_sent', 'disputed'].includes(p.status));

  return (
    <>
      {o.status === 'cancelled' && (
        <div role="alert" className="mb-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-900 ring-1 ring-rose-200">
          <div className="font-semibold">Commande annulée{cancelEvent?.created_at ? ` le ${d(cancelEvent.created_at)}` : ''} : n’effectuez plus aucun paiement, ni à l’importateur ni au fournisseur.</div>
          {cancelEvent?.note && cancelEvent.note !== 'Commande annulée' && <p className="mt-1">Motif : {cancelEvent.note}</p>}
          <p className="mt-1">
            {paidSomething
              ? 'Un paiement a déjà été déclaré sur cette commande : CabaHub vous contacte pour son traitement (remboursement ou report sur une nouvelle commande).'
              : 'Aucun paiement n’a été enregistré sur cette commande.'}{' '}
            Les instructions d’achat et de paiement ne sont plus actives.
          </p>
          {isClient && (
            <Link href={o.product_id ? '/produits' : o.trip_id ? `/voyages/${o.trip_id}` : '/client/commandes/nouvelle'} className="btn-secondary btn-sm mt-3">
              Refaire une demande
            </Link>
          )}
        </div>
      )}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="h1">{o.number}</h1>
            <StatusBadge map={ORDER_STATUS} value={o.status} />
            <Badge tone="gray">{ORDER_TYPES[o.type]}</Badge>
          </div>
          <p className="muted mt-1">
            {o.origin_city} → {o.dest_city}
            {o.depart_date && <> · départ {d(o.depart_date)}, arrivée {d(o.arrive_date)}</>} · créée le {d(o.created_at)}
          </p>
          <p className="muted">
            {admin ? (
              <>Client : <Link className="link" href={`/admin/utilisateurs/${o.client_id}`}>{o.client_company}</Link>{o.importer_id && <> · Importateur : <Link className="link" href={`/admin/utilisateurs/${o.importer_id}`}>{o.importer_company}</Link></>}</>
            ) : isClient ? (
              o.importer_id ? <>Importateur : {alias({ id: o.importer_id, role: 'importer' })}</> : 'En attente d’un importateur'
            ) : (
              <>Client : {alias({ id: o.client_id, role: 'client' })}{o.client_activity ? ` · ${o.client_activity}` : ''}</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/pdf/commande/${o.id}?doc=devis`} target="_blank" className="btn-secondary btn-sm">Devis PDF</a>
          {o.importer_id && <a href={`/api/pdf/commande/${o.id}?doc=bon`} target="_blank" className="btn-secondary btn-sm">Bon de commande</a>}
          {o.importer_id && <a href={`/api/pdf/commande/${o.id}?doc=paiements`} target="_blank" className="btn-secondary btn-sm">Paiements</a>}
          {(canAct) && o.final_weight_kg && <a href={`/api/pdf/commande/${o.id}?doc=declaration`} target="_blank" className="btn-secondary btn-sm">Déclaration + étiquette</a>}
          {['delivered', 'completed'].includes(o.status) && <a href={`/api/pdf/commande/${o.id}?doc=remise`} target="_blank" className="btn-secondary btn-sm">Bon de remise</a>}
          <a href={`/suivi/${o.public_token}`} target="_blank" className="btn-secondary btn-sm">Lien de suivi</a>
        </div>
      </div>
      <Flash sp={sp} />
      {admin && o.source === 'landing' && (
        <div className={`mb-5 rounded-xl p-4 text-sm ring-1 ${o.guest_confirmed_at ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : 'bg-amber-50 text-amber-900 ring-amber-200'}`}>
          <div>
            <b>Commande sans compte</b> : {o.guest_name}{o.guest_wilaya && <>, {o.guest_wilaya}</>}, {o.client_phone}.{' '}
            {o.guest_confirmed_at ? <>Confirmée le {dt(o.guest_confirmed_at)}.</> : <>À confirmer avec le client : l’importateur ne peut pas l’accepter avant.</>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-sm inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 font-semibold text-white">WhatsApp au client</a>}
            {o.client_phone && <a href={`tel:${o.client_phone}`} className="btn-secondary btn-sm">Appeler</a>}
            {!o.guest_confirmed_at && (
              <form action={confirmGuestOrder} className="flex gap-2">
                <input type="hidden" name="order_id" value={o.id} />
                <input type="hidden" name="channel" value="WhatsApp ou téléphone" />
                <button className="btn-primary btn-sm">Client joint : commande confirmée</button>
              </form>
            )}
          </div>
        </div>
      )}
      {!admin && u.role === 'importer' && o.source === 'landing' && !o.guest_confirmed_at && (
        <div className="mb-5"><Alert tone="amber">CabaHub confirme d’abord cette commande avec le client. Vous pourrez l’accepter juste après.</Alert></div>
      )}
      {o.approval_needed && (
        <div className="mb-6">
          <Alert tone="amber">
            <div className="font-semibold">Changement de prix à valider</div>
            <div className="mt-1">{o.approval_needed} Nouveau total : <b>{da(t.total)}</b>.</div>
            {(isClient || admin) && (
              <form action={approveChange} className="mt-3 flex gap-2">
                <input type="hidden" name="order_id" value={o.id} />
                <DecisionButton value="accept" className="btn-primary btn-sm">J’accepte</DecisionButton>
                <DecisionButton value="refuse" className="btn-danger btn-sm">Je refuse (CabaHub tranche)</DecisionButton>
              </form>
            )}
            {isImporter && <div className="mt-1 text-xs">En attente de l’accord du client. Vous ne pouvez pas passer à l’étape suivante d’ici là.</div>}
          </Alert>
        </div>
      )}

      {/* Téléphone : l’essentiel en haut (prochain paiement, total, accès rapides), le détail reste plus bas. */}
      {(() => {
        const next = payments.find((p) => p.status === 'due' || p.status === 'disputed');
        const label = next ? (next.kind === 'goods' ? (o.advance_pct != null ? `Acompte de ${Number(o.advance_pct)} %` : 'Paiement avant achat') : o.advance_pct != null ? `Solde de ${100 - Number(o.advance_pct)} %` : 'Paiement à la remise') : null;
        return (
          <div className="mb-4 grid grid-cols-2 gap-2 lg:hidden">
            <div className="col-span-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Total</span>
                <span className="text-xl font-extrabold text-brand-700">{da(t.total)}</span>
              </div>
              {next && (isClient || admin) && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
                  <span><b>À faire :</b> {label}{next.kind === 'final' ? ' à la remise' : ''}</span>
                  <b className="shrink-0">{da(next.amount_da)}</b>
                </div>
              )}
            </div>
            {payments.length > 0 && <a href="#paiements" className="btn-secondary"><CreditCard className="h-4 w-4" strokeWidth={1.85} aria-hidden /> Paiements</a>}
            <a href="#messages" className="btn-secondary"><MessageSquare className="h-4 w-4" strokeWidth={1.85} aria-hidden /> Messages</a>
          </div>
        );
      })()}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {u.role === 'importer' && o.status === 'open' && (!o.importer_id || isImporter) && (
            <Section title={o.importer_id ? 'Cette commande vous est proposée' : 'Prendre cette commande'}>
              <p className="muted mb-4">
                Vous toucherez <b>{da(t.importerEarn)}</b> net ({kg(t.billableKg)} × {n(o.importer_rate_da)} DA/kg
                {o.type === 'buy_advance' ? ` + commission d’achat ${da(t.purchaseImporter)}` : ''}).
              </p>
              {myTrips.length === 0 ? (
                <Alert tone="amber">Publiez d’abord un voyage sur ce trajet. <Link href="/importateur/voyages/nouveau" className="underline">Publier un voyage</Link></Alert>
              ) : (
                <div className="flex flex-wrap items-end gap-3">
                  <form action={acceptOrder} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="order_id" value={o.id} />
                    <label className="block">
                      <span className="label">Sur quel voyage ?</span>
                      <select name="trip_id" defaultValue={o.trip_id ?? ''} className="input">
                        {myTrips.map((tr) => <option key={tr.id} value={tr.id}>Départ {d(tr.depart_date)} · {kg(tr.capacity_kg)}</option>)}
                      </select>
                    </label>
                    <button className="btn-primary">Accepter</button>
                  </form>
                  {o.importer_id && (
                    <form action={refuseOrder} className="flex items-end gap-2">
                      <input type="hidden" name="order_id" value={o.id} />
                      <input name="reason" placeholder="Motif du refus" className="input" />
                      <button className="btn-secondary">Refuser</button>
                    </form>
                  )}
                </div>
              )}
            </Section>
          )}

          <Section title="Suivi">
            <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">
              {flow.map((s, i) => {
                const done = reached.has(s) || (curIdx >= 0 && i <= curIdx);
                const evs = events.filter((e) => e.status === s);
                return (
                  <li key={s} className="relative">
                    <span className={`absolute -left-[31px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${done ? 'bg-brand-600' : 'bg-slate-300'}`} />
                    <div className={`text-sm font-semibold ${done ? '' : 'text-ink-soft'}`}>{ORDER_STATUS[s]?.label}</div>
                    {evs.map((e) => (
                      <div key={e.id} className="mt-0.5 text-xs text-ink-soft">
                        {dt(e.created_at)} · {who(e.actor_role, e.actor_uid)}{e.note ? ` · ${e.note}` : ''} {e.file_id && fileLink(e.file_id, 'preuve')}
                      </div>
                    ))}
                  </li>
                );
              })}
            </ol>
            {canAct && nxt && !o.approval_needed && (
              <form action={advanceOrder} className="mt-6 rounded-xl bg-brand-50 p-4 ring-1 ring-brand-200">
                <input type="hidden" name="order_id" value={o.id} />
                <input type="hidden" name="to" value={nxt} />
                <div className="font-semibold">Étape suivante : {ORDER_STATUS[nxt]?.label}</div>
                <p className="muted mt-1">{STEP_HELP[nxt]}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {nxt === 'purchased' && o.type === 'buy_advance' && (
                    <label className="block"><span className="label">Montant réellement payé ({o.currency})</span><input name="goods_actual" inputMode="decimal" required className="input" defaultValue={o.goods_est_foreign} /></label>
                  )}
                  {nxt === 'weighed' && (
                    <label className="block"><span className="label">Poids pesé (kg)</span><input name="final_weight" inputMode="decimal" required className="input" defaultValue={o.est_weight_kg} /></label>
                  )}
                  {nxt === 'in_transit' && (
                    <label className="block"><span className="label">Numéro de vol</span><input name="flight" required className="input" defaultValue={o.trip_flight ?? ''} placeholder="AH1023" /></label>
                  )}
                  {nxt === 'ready' && (
                    <label className="block sm:col-span-2"><span className="label">Lieu et créneau de remise</span><input name="handover" required className="input" defaultValue={o.handover_place ?? ''} placeholder="Alger centre, samedi 10 h - 12 h" /></label>
                  )}
                  {nxt === 'delivered' && (
                    <label className="block"><span className="label">Code du client (4 chiffres)</span><input name="code" required inputMode="numeric" maxLength={4} className="input text-lg tracking-[0.5em]" /></label>
                  )}
                  {['purchased', 'weighed', 'arrived', 'in_transit'].includes(nxt) && (
                    <label className="block"><span className="label">Photo / preuve {['purchased', 'weighed'].includes(nxt) && <span className="text-red-600">*</span>}</span><input type="file" name="proof" accept="image/*,application/pdf" capture="environment" className="input" /></label>
                  )}
                  <label className="block sm:col-span-2"><span className="label">Note (facultatif)</span><input name="note" className="input" /></label>
                </div>
                <button className="btn-primary mt-3">Valider l’étape</button>
              </form>
            )}
            {canAct && o.status === 'accepted' && o.type === 'buy_advance' && (
              <p className="mt-4 muted">L’achat sera possible dès que vous aurez confirmé la réception du paiement de la marchandise.</p>
            )}
          </Section>

          {o.type === 'buy_advance' && o.importer_id && (canAct || isClient) && (
            <Section title="Document d’achat (micro-importation)">
              <p className="muted">
                Avant d’acheter, l’importateur imprime le <b>bon de commande et mandat d’achat</b> généré par CabaHub, le signe, y appose son cachet
                et le dépose ici. Il lui sert de justificatif pour la déclaration préalable des marchandises et le paiement avec sa carte
                internationale adossée à son compte devises BEA (décret exécutif n° 25-170).
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a href={`/api/pdf/commande/${o.id}?doc=mandat`} target="_blank" className="btn-secondary">1. Télécharger le document à imprimer</a>
                {mandate ? (
                  <a href={`/api/files/${mandate.id}`} target="_blank" className="btn-secondary">✓ Document cacheté : voir</a>
                ) : (
                  <Badge tone="amber">Document cacheté pas encore déposé</Badge>
                )}
              </div>
              {canAct && (
                <form action={uploadMandate} className="mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                  <input type="hidden" name="order_id" value={o.id} />
                  <label className="block min-w-60 flex-1">
                    <span className="label">2. {mandate ? 'Remplacer le' : 'Déposer le'} document signé et cacheté</span>
                    <input type="file" name="mandate" required accept="image/*,application/pdf" capture="environment" className="input" />
                  </label>
                  <button className="btn-primary">Enregistrer</button>
                </form>
              )}
              {canAct && !mandate && ['accepted', 'goods_paid'].includes(o.status) && (
                <p className="mt-2 text-xs text-ink-soft">L’étape « Achetée » est bloquée tant que ce document n’est pas déposé.</p>
              )}
            </Section>
          )}

          {o.type === 'buy_advance' && (isImporter || admin) && t.goodsPayment < t.goodsDa && (
            <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
              <b>Attention avance :</b> l’acompte du client ({n(t.goodsPayment)} DA) ne couvre pas toute la marchandise ({n(t.goodsDa)} DA).
              L’importateur avance {n(t.goodsDa - t.goodsPayment)} DA, récupérés avec le solde à la remise.
            </div>
          )}
          {selfBuy && (isClient || admin) && o.status !== 'cancelled' && (
            <SelfBuyKit
              orderNumber={o.number}
              confirmed={selfBuyOpen}
              supplier={supplier ? { name: supplier.name, contact: o.supplier_contact || supplier.contact, store: supplier.store_url, payment: (supplier.source_info as Record<string, string> | null)?.['Conditions de paiement'] ?? null } : null}
              product={{ title: product?.title ?? o.number, url: product?.source_url ?? items[0]?.url }}
              qty={Number(items[0]?.qty ?? 1)}
              unit={((items[0]?.details as string | undefined) ?? '').match(/Unité : ([^·]+)/)?.[1]?.trim() ?? 'unités'}
              options={optionText || undefined}
              address={tripRow?.china_address}
              hasProforma={/proforma|pro forma|\bpi\b|invoice|facture/.test(fileNames) || helpReqs.some((h) => h.kind === 'proforma')}
              hasProof={/paiement|payment|receipt|re[cç]u|virement|transfer|alipay/.test(fileNames)}
            />
          )}
          {selfBuy && admin && ['open', 'accepted'].includes(o.status) && (
            <form action={convertToCabahubBuy} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
              <input type="hidden" name="order_id" value={o.id} />
              <span>Le client n’arrive pas à acheter lui-même ? Passez la commande en « CabaHub achète pour moi » (acompte puis solde, prix des articles conservé).</span>
              <button className="btn-secondary btn-sm">Convertir en achat par CabaHub</button>
            </form>
          )}
          {(isClient || admin) && o.product_id && !['completed', 'cancelled'].includes(o.status) && (
            <HelpBox
              orderId={o.id}
              back={`/commandes/${o.id}`}
              kinds={selfBuy ? undefined : ['autre', 'traduire']}
              requests={helpReqs as never}
            />
          )}
          {isBuy && supplierVisible && !(selfBuy && isClient) && (o.supplier_info || o.supplier_contact || o.supplier_address) && (
            <Section title="Fournisseur">
              <dl className="grid gap-2 text-sm sm:grid-cols-[160px_1fr]">
                {o.supplier_info && <><dt className="text-ink-soft">Fournisseur, n° de commande</dt><dd>{o.supplier_info}</dd></>}
                {o.supplier_contact && <><dt className="text-ink-soft">Contact</dt><dd className="font-medium">{o.supplier_contact}</dd></>}
                {o.supplier_address && <><dt className="text-ink-soft">Adresse</dt><dd>{o.supplier_address}</dd></>}
              </dl>
              {isClient && selfBuyOpen ? (
                <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-200">
                  <b>Vous achetez vous-même.</b> Payez directement ce fournisseur depuis l’Algérie (carte internationale, virement), en lui demandant de livrer
                  à l’importateur CabaHub. Déposez ensuite la facture ou la preuve de paiement dans les pièces jointes : l’importateur récupère la marchandise et la ramène.
                </div>
              ) : (
                <p className="mt-3 text-xs text-ink-soft">Les documents du fournisseur (facture pro forma, liste, photos) sont dans les pièces jointes ci-dessous.</p>
              )}
            </Section>
          )}
          {product && (
            <p className="text-sm">Produit du catalogue : <a href={`/produits/${product.slug}`} target="_blank" className="link">{product.title}</a></p>
          )}
          {supplier && supplierVisible && !isClient && (
            <Section title={`Fiche fournisseur CabaHub · F-${String(supplier.id).padStart(3, '0')}`}>
              <div className="mb-3"><Badge tone={TRUST[supplier.trust_level].tone}>{TRUST[supplier.trust_level].label}</Badge></div>
              <dl className="grid gap-2 text-sm sm:grid-cols-[180px_1fr]">
                <dt className="text-ink-soft">Société</dt><dd>{supplier.name}{supplier.city ? `, ${supplier.city}` : ''}</dd>
                {supplier.contact_name && <><dt className="text-ink-soft">Interlocuteur</dt><dd>{supplier.contact_name}</dd></>}
                {supplier.contact && <><dt className="text-ink-soft">Contact</dt><dd className="font-medium">{supplier.contact}</dd></>}
                {supplier.store_url && <><dt className="text-ink-soft">Boutique</dt><dd><a href={supplier.store_url} target="_blank" rel="noopener noreferrer" className="link break-all">{supplier.store_url}</a></dd></>}
                <dt className="text-ink-soft">Paiement accepté</dt><dd>{(supplier.payment_methods as string[]).map((m) => PAY_METHODS[m] ?? m).join(', ') || '-'} · frais carte {n(supplier.card_fee_pct)} %</dd>
                <dt className="text-ink-soft">Livraison</dt><dd>{supplier.hotel_delivery ? `À l’hôtel${supplier.hotel_delivery_days ? ` en ${supplier.hotel_delivery_days} jours` : ''}${supplier.hotel_delivery_free ? ', gratuite' : ''}` : 'Pas de livraison à l’hôtel'}{supplier.pickup_possible ? ' · retrait à l’usine possible' : ''}</dd>
                <dt className="text-ink-soft">Documents</dt><dd>{[supplier.docs_proforma && 'pro forma', supplier.docs_invoice && 'facture + colisage au nom de l’agent', supplier.docs_lab && 'analyses labo'].filter(Boolean).join(', ') || 'à demander'}</dd>
                {supplier.moq_note && <><dt className="text-ink-soft">Minimum</dt><dd>{supplier.moq_note}</dd></>}
                {admin && supplier.internal_note && <><dt className="text-ink-soft">Note interne</dt><dd>{supplier.internal_note}</dd></>}
              </dl>
              <p className="mt-3 rounded-lg bg-brand-50 p-3 text-xs text-brand-900">
                Envoyez l’adresse de votre hôtel au fournisseur au moins {supplier.hotel_delivery_days ? Number(supplier.hotel_delivery_days) + 2 : 5} jours avant votre départ de Chine, demandez la facture pro forma à votre nom et vérifiez l’étiquetage à la réception.
              </p>
              {canRate && (
                <form action={rateSupplier} className="mt-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                  <input type="hidden" name="order_id" value={o.id} />
                  <div className="mb-2 text-sm font-semibold">Évaluez ce fournisseur (aide CabaHub à orienter les clients)</div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[['quality', 'Qualité'], ['reliability', 'Fiabilité'], ['communication', 'Communication']].map(([k, l]) => (
                      <label key={k} className="text-sm">{l}<select name={k} defaultValue="5" className="input mt-1">{[5, 4, 3, 2, 1].map((x) => <option key={x}>{x}</option>)}</select></label>
                    ))}
                  </div>
                  <input name="comment" className="input mt-2" placeholder="Commentaire : délais, emballage, conformité…" />
                  <button className="btn-secondary btn-sm mt-2">Envoyer l’évaluation</button>
                </form>
              )}
            </Section>
          )}
          {isBuy && u.role === 'importer' && o.status === 'open' && (o.supplier_contact || o.supplier_address) && (
            <p className="muted">Le contact et l’adresse du fournisseur s’affichent dès que vous acceptez la commande.</p>
          )}

          <Section title={o.type === 'transport' ? 'Contenu' : 'Articles'}>
            {items.length === 0 ? <p className="muted">Aucun article détaillé.</p> : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th></th><th>Article</th><th>Qté</th>{o.type === 'buy_advance' && <th>Prix unit.</th>}<th>Détails</th></tr></thead>
                  <tbody>
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td>
                          {canAct && o.type !== 'transport' ? (
                            <form action={toggleItem}>
                              <input type="hidden" name="order_id" value={o.id} />
                              <input type="hidden" name="item_id" value={it.id} />
                              <button title="Cocher comme acheté" className={`h-5 w-5 rounded border ${it.purchased ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`}>{it.purchased ? '✓' : ''}</button>
                            </form>
                          ) : it.purchased ? '✓' : ''}
                        </td>
                        <td>
                          <div className="font-medium">{it.label}</div>
                          {it.url && !(isClient && o.product_id && !selfBuyOpen) && <a href={it.url} target="_blank" rel="noopener noreferrer" className="link text-xs break-all">{it.url.slice(0, 60)}</a>}
                        </td>
                        <td>{n(it.qty)}</td>
                        {o.type === 'buy_advance' && <td>{n(it.unit_price, 2)} {o.currency}</td>}
                        <td className="text-xs">{it.details}{it.replacement_ok && <div><Badge tone="green">Remplacement accepté</Badge></div>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {files.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 text-sm font-semibold">Pièces jointes</div>
                <ul className="flex flex-wrap gap-2">
                  {files.map((f) => <li key={f.id}><a href={`/api/files/${f.id}`} target="_blank" className="btn-secondary btn-sm">{f.name}</a></li>)}
                </ul>
              </div>
            )}
            {o.notes && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm"><b>Remarques :</b> {o.notes}</p>}
          </Section>

          {(o.importer_id || admin) && (
            <Section title="Messages">
              <p className="mb-3 rounded-lg bg-slate-50 p-3 text-xs text-ink-soft">
                Échangez ici sur les articles, le fournisseur, les photos et les remplacements. Les téléphones, e-mails et réseaux sont masqués
                automatiquement : CabaHub suit la conversation et peut autoriser le partage si nécessaire.
              </p>
              <div id="messages" className="max-h-[60vh] scroll-mt-20 space-y-3 overflow-y-auto lg:max-h-[480px]">
                {messages.length === 0 && <p className="muted">Aucun message pour l’instant.</p>}
                {messages.map((m) => {
                  const mine = m.sender_id === u.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${mine ? 'bg-brand-600 text-white' : m.sender_role === 'admin' || m.sender_role === 'superadmin' ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-slate-100'}`}>
                        <div className={`text-[11px] ${mine ? 'text-white/70' : 'text-ink-soft'}`}>{who(m.sender_role, m.sender_id)} · {dt(m.created_at)}{m.masked && ' · masqué'}</div>
                        <div className="whitespace-pre-wrap">{m.body}</div>
                        {m.file_id && <a href={`/api/files/${m.file_id}`} target="_blank" className={`mt-1 inline-flex items-center gap-1 text-xs underline ${mine ? 'text-white' : 'text-brand-700'}`}><Paperclip className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden /> {m.file_name ?? 'pièce jointe'}</a>}
                        {mine && <div className="mt-0.5 text-right text-[10px] text-white/70">{m.read_at ? 'Vu ✓✓' : 'Envoyé ✓'}</div>}
                        {admin && m.original_body && <div className="mt-1 border-t border-amber-300 pt-1 text-xs text-red-700">Original : {m.original_body}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
              {o.status !== 'cancelled' && (
                <ChatComposer action={sendMessage} orderId={o.id} role={admin ? 'admin' : isImporter ? 'importer' : 'client'} />
              )}
              <ChatAutoRefresh />
            </Section>
          )}
        </div>

        <div className="space-y-6">
          <Section title="Prix">
            <dl className="space-y-2 text-sm">
              {(isClient || admin) && (
                <>
                  <div className="flex justify-between"><dt className="text-ink-soft">Transport ({kg(t.billableKg)})</dt><dd>{da(t.transportClient)}</dd></div>
                  {o.type === 'buy_advance' && <div className="flex justify-between"><dt className="text-ink-soft">Marchandise ({n(o.goods_actual_foreign ?? o.goods_est_foreign, 2)} {o.currency}{Number(o.local_fees_foreign) > 0 ? `, dont ${n(o.local_fees_foreign, 2)} de frais sur place` : ''})</dt><dd>{da(t.goodsDa)}</dd></div>}
                  {o.type === 'buy_advance' && <div className="flex justify-between"><dt className="text-ink-soft">Commission d’achat</dt><dd>{da(t.purchaseClient)}</dd></div>}
                  <div className="flex justify-between"><dt className="text-ink-soft">Frais de service</dt><dd>{da(t.serviceFee)}</dd></div>
                  {t.adjustment !== 0 && <div className="flex justify-between"><dt className="text-ink-soft">Ajustement ({o.adjustment_reason})</dt><dd>{da(t.adjustment)}</dd></div>}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><dt>Total client</dt><dd className="text-brand-600">{da(t.total)}</dd></div>
                </>
              )}
              {(isImporter || admin || u.role === 'importer') && (
                <div className={`${isClient || admin ? 'mt-3 border-t border-dashed border-slate-200 pt-3' : ''} space-y-2`}>
                  <div className="flex justify-between"><dt className="text-ink-soft">Vos gains nets</dt><dd className="font-semibold text-emerald-700">{da(t.importerEarn)}</dd></div>
                  <div className="flex justify-between"><dt className="text-ink-soft">À encaisser du client</dt><dd>{da(t.total)}</dd></div>
                  {o.type === 'buy_advance' && <div className="flex justify-between"><dt className="text-ink-soft">dont marchandise remboursée</dt><dd>{da(t.goodsDa)}</dd></div>}
                  <div className="flex justify-between"><dt className="text-ink-soft">Part CabaHub à reverser</dt><dd className="font-semibold">{da(t.cabahub)}</dd></div>
                </div>
              )}
              <p className="pt-2 text-xs text-ink-soft">Tarif {n(o.importer_rate_da)} DA/kg + marge {n(o.margin_pct, 1)} % · 1 {o.currency} = {n(o.rate_da, 2)} DA · prix figé le {d(o.created_at)}</p>
            </dl>
          </Section>

          {payments.length > 0 && (
            <div id="paiements" className="scroll-mt-20" />
          )}
          {payments.length > 0 && (
            <Section title="Paiements">
              <p className="mb-3 text-xs text-ink-soft">L’argent ne passe pas par CabaHub : le client paie l’importateur et chaque paiement est prouvé puis confirmé ici.</p>
              <div className="space-y-4">
                {payments.map((p) => (
                  <div key={p.id} className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold">{p.kind === 'goods' ? (o.advance_pct != null ? `Acompte de ${Number(o.advance_pct)} % (avant achat)` : 'Marchandise (avant achat)') : o.advance_pct != null ? `Solde de ${100 - Number(o.advance_pct)} % (à la remise)` : 'Paiement à la remise'}</div>
                      <StatusBadge map={PAY_STATUS} value={p.status} />
                    </div>
                    <div className="mt-1 text-lg font-bold">{da(p.amount_da)}</div>
                    {p.method && <div className="text-xs text-ink-soft">{p.method}{p.note ? ` · ${p.note}` : ''} {p.proof_file && fileLink(p.proof_file, 'voir la preuve')}</div>}
                    {(isClient || admin) && p.status !== 'confirmed' && o.importer_id && (
                      <form action={sendProof} className="mt-3 space-y-2">
                        <input type="hidden" name="order_id" value={o.id} />
                        <input type="hidden" name="payment_id" value={p.id} />
                        <select name="method" className="input" required defaultValue="">
                          <option value="" disabled>Moyen de paiement…</option>
                          <option>Espèces</option><option>CCP</option><option>BaridiMob</option><option>Virement bancaire</option><option>Autre</option>
                        </select>
                        <input type="file" name="proof" accept="image/*,application/pdf" className="input" />
                        <input name="note" placeholder="Référence, date (facultatif)" className="input" />
                        <button className="btn-secondary btn-sm w-full">{p.status === 'proof_sent' ? 'Renvoyer la preuve' : 'J’ai payé, envoyer la preuve'}</button>
                      </form>
                    )}
                    {canAct && p.status !== 'confirmed' && (
                      <form action={confirmPayment} className="mt-3 flex flex-wrap gap-2">
                        <input type="hidden" name="order_id" value={o.id} />
                        <input type="hidden" name="payment_id" value={p.id} />
                        <DecisionButton value="confirm" className="btn-primary btn-sm">J’ai reçu l’argent</DecisionButton>
                        {p.status === 'proof_sent' && <DecisionButton value="dispute" className="btn-ghost btn-sm">Pas reçu</DecisionButton>}
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {isClient && o.importer_id && !['completed', 'cancelled'].includes(o.status) && (
            <Section title="Votre code de remise">
              <div className="text-center text-4xl font-extrabold tracking-[0.4em] text-brand-600">{o.delivery_code}</div>
              <p className="mt-2 text-center text-xs text-ink-soft">Donnez-le à l’importateur uniquement quand vous avez reçu votre marchandise.</p>
              {o.handover_info && <p className="mt-3 rounded-lg bg-brand-50 p-3 text-sm"><b>Remise :</b> {o.handover_info}</p>}
            </Section>
          )}

          {(o.importer_id || admin) && (
            <Section title="Coordonnées">
              {showContacts ? (
                <div className="space-y-2 text-sm">
                  {(admin || isImporter) && <div><b>Client :</b> {o.client_company} · {o.client_phone ?? '—'} {o.client_email ? `· ${o.client_email}` : ''}</div>}
                  {(admin || isClient) && o.importer_id && <div><b>Importateur :</b> {o.importer_company} · {o.importer_phone ?? '—'}{o.importer_payment_info ? ` · Paiement : ${o.importer_payment_info}` : ''}</div>}
                  {!o.contact_shared && <p className="text-xs text-ink-soft">Visible par l’admin seulement.</p>}
                </div>
              ) : (
                <>
                  <p className="text-sm text-ink-soft">Les coordonnées restent masquées. Si vous en avez besoin (paiement par CCP, remise), demandez l’autorisation à CabaHub.</p>
                  {contactReq[0]?.status === 'pending' ? (
                    <p className="mt-3"><Badge tone="amber">Demande en cours</Badge></p>
                  ) : (
                    <form action={requestContact} className="mt-3 space-y-2">
                      <input type="hidden" name="order_id" value={o.id} />
                      <input name="reason" placeholder="Pourquoi ? (ex. paiement CCP)" className="input" />
                      <button className="btn-secondary btn-sm w-full">Demander le partage</button>
                    </form>
                  )}
                  {contactReq[0]?.status === 'rejected' && <p className="mt-2 text-xs text-red-700">La dernière demande a été refusée.</p>}
                </>
              )}
            </Section>
          )}

          {isClient && ['delivered', 'completed'].includes(o.status) && (
            <Section title="Noter l’importateur">
              {o.rating ? <p className="text-sm">Votre note : {'★'.repeat(o.rating)}{'☆'.repeat(5 - o.rating)} {o.rating_comment}</p> : (
                <form action={rateOrder} className="space-y-2">
                  <input type="hidden" name="order_id" value={o.id} />
                  <select name="rating" className="input" defaultValue="5">{[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{'★'.repeat(r)} ({r}/5)</option>)}</select>
                  <input name="comment" placeholder="Commentaire (facultatif)" className="input" />
                  <button className="btn-primary btn-sm w-full">Envoyer la note</button>
                </form>
              )}
            </Section>
          )}

          {(isClient || isImporter) && !['cancelled', 'disputed', 'open'].includes(o.status) && (
            <Section title="Un problème ?">
              <form action={reportProblem} className="space-y-2">
                <input type="hidden" name="order_id" value={o.id} />
                <textarea name="reason" rows={2} placeholder="Colis manquant, article non conforme, retard…" className="input" />
                <input type="file" name="proof" accept="image/*,application/pdf" className="input" />
                <button className="btn-secondary btn-sm w-full">Signaler à CabaHub</button>
              </form>
            </Section>
          )}

          {isClient && o.status === 'open' && (
            <form action={cancelOrder}>
              <input type="hidden" name="order_id" value={o.id} />
              <button className="btn-ghost btn-sm w-full text-red-700">Annuler la commande</button>
            </form>
          )}

          {admin && (
            <Section title="Actions admin">
              <div className="space-y-5 text-sm">
                {o.status === 'open' && myTrips.length > 0 && (
                  <form action={acceptOrder} className="space-y-2">
                    <input type="hidden" name="order_id" value={o.id} />
                    <div className="font-semibold">Attribuer à un voyage</div>
                    <select name="trip_id" className="input">
                      {myTrips.map((tr) => <option key={tr.id} value={tr.id}>{tr.company} · départ {d(tr.depart_date)}</option>)}
                    </select>
                    <button className="btn-primary btn-sm w-full">Attribuer</button>
                  </form>
                )}
                <form action={adminOrderUpdate} className="space-y-2">
                  <input type="hidden" name="order_id" value={o.id} />
                  <input type="hidden" name="what" value="status" />
                  <div className="font-semibold">Forcer le statut</div>
                  <select name="status" defaultValue={o.status} className="input">
                    {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                  <input name="reason" placeholder="Motif (litige tranché, etc.)" className="input" />
                  <button className="btn-secondary btn-sm w-full">Appliquer</button>
                </form>
                <form action={adminOrderUpdate} className="space-y-2">
                  <input type="hidden" name="order_id" value={o.id} />
                  <input type="hidden" name="what" value="adjust" />
                  <div className="font-semibold">Ajuster le prix (DA, négatif = remise)</div>
                  <input name="adjustment" defaultValue={o.adjustment_da} inputMode="decimal" className="input" />
                  <input name="reason" required defaultValue={o.adjustment_reason ?? ''} placeholder="Motif obligatoire" className="input" />
                  <button className="btn-secondary btn-sm w-full">Enregistrer</button>
                </form>
                <form action={adminOrderUpdate} className="space-y-2">
                  <input type="hidden" name="order_id" value={o.id} />
                  <input type="hidden" name="what" value="contact" />
                  <input type="hidden" name="share" value={o.contact_shared ? '0' : '1'} />
                  <div className="font-semibold">Coordonnées</div>
                  <button className="btn-secondary btn-sm w-full">{o.contact_shared ? 'Retirer le partage' : 'Autoriser le partage'}</button>
                </form>
                {payments.map((p) => (
                  <form key={p.id} action={adminOrderUpdate} className="flex gap-2">
                    <input type="hidden" name="order_id" value={o.id} />
                    <input type="hidden" name="what" value="payment" />
                    <input type="hidden" name="payment_id" value={p.id} />
                    <select name="pay_status" defaultValue={p.status} className="input">
                      {Object.entries(PAY_STATUS).map(([k, v]) => <option key={k} value={k}>{p.kind === 'goods' ? 'Acompte' : 'Solde'} : {v.label}</option>)}
                    </select>
                    <button className="btn-secondary btn-sm">OK</button>
                  </form>
                ))}
                <div className="rounded-lg bg-slate-50 p-3 text-xs">Code de remise : <b>{o.delivery_code}</b></div>
                <form action={cancelOrder}>
                  <input type="hidden" name="order_id" value={o.id} />
                  <button className="btn-ghost btn-sm w-full text-red-700">Annuler la commande</button>
                </form>
              </div>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
