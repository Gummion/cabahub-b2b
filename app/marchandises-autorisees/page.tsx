import Link from 'next/link';
import { AlertTriangle, Ban, CheckCircle2, HelpCircle, PackageCheck, ShieldCheck } from 'lucide-react';
import { createProductVerification } from '@/app/actions/verifications';
import { PublicFooter, PublicHeader } from '@/components/brand';
import { SubmitButton } from '@/components/SubmitButton';
import { Flash } from '@/components/ui';
import { getUser } from '@/lib/auth';
import { breadcrumbLd, faqLd, JsonLd } from '@/lib/seo';
import { WILAYAS } from '@/lib/wilayas';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Marchandises autorisées et interdites en micro-importation (Algérie)',
  description:
    'Liste claire des produits autorisés, soumis à vérification ou refusés par CabaHub et les douanes algériennes en transport aérien au kilo (Chine, Turquie, France, Dubaï).',
  alternates: { canonical: '/marchandises-autorisees' },
};

const ALLOWED: [string, string][] = [
  ['Textile, habillement et accessoires', 'Vêtements, tissus, chaussures, sacs, maroquinerie, mercerie et articles de mode sans contrefaçon.'],
  ['Accessoires téléphone et informatique', 'Coques, câbles, chargeurs secteur sans batterie, supports, périphériques simples et pièces non réglementées.'],
  ['Emballage, packaging et fournitures', 'Boîtes, flacons vides, étiquettes, rubans, sachets, fournitures de bureau et de boutique.'],
  ['Outillage léger et pièces détachées', 'Petits outils à main, pièces mécaniques ou plastiques standards, quincaillerie et composants non dangereux.'],
  ['Matières premières sèches non réglementées', 'Poudres ou granulés industriels non dangereux, clairement identifiés avec fiche produit ou pro forma.'],
  ['Équipements légers de boutique ou d’atelier', 'Petit matériel professionnel (hors dispositifs médicaux ou appareils à risque) compatible avec un bagage aérien.'],
];

const CONDITIONAL: [string, string][] = [
  ['Appareils avec batterie intégrée', 'Acceptés au cas par cas selon les règles de la compagnie aérienne (en cabine uniquement, quantité limitée).'],
  ['Cosmétiques, soins et liquides', 'Flacons scellés d’origine uniquement, en quantité raisonnable ; les contenants non scellés ou sous pression sont refusés.'],
  ['Compléments alimentaires et matières actives', 'Vérification préalable du produit, du fournisseur et des certificats d’analyse avant validation de la commande.'],
  ['Électronique radio / Wi-Fi / Bluetooth', 'Vérification selon la nature et la quantité de l’appareil pour éviter tout blocage à l’arrivée.'],
  ['Articles fragiles ou hors gabarit', 'Le colis doit supporter la soute : emballage renforcé obligatoire par le fournisseur avant dépôt chez l’importateur.'],
];

const PROHIBITED: [string, string][] = [
  ['Médicaments et dispositifs médicaux réglementés', 'Tout produit pharmaceutique, vaccin, substance contrôlée ou matériel médical soumis à autorisation du ministère de la Santé.'],
  ['Contrefaçons et copies de marques', 'Répliques de marques déposées (vêtements, parfums, montres, électronique) : saisies en douane et refusées sans exception.'],
  ['Batteries lithium seules et produits dangereux', 'Powerbanks en gros lot, cellules nues, produits inflammables, aérosols, gaz sous pression, acides, solvants ou aimants puissants.'],
  ['Armes, drones et équipements sensibles', 'Armes blanches ou à feu, répliques airsoft, lunettes de visée, caméras espion, drones et équipements de télécommunication sensibles.'],
  ['Tabac, e-liquides, alcool et stupéfiants', 'Cigarettes, puff, liquides nicotinés, boissons alcoolisées et toute substance illicite.'],
  ['Denrées périssables, espèces et métaux précieux', 'Aliments frais, plantes, graines, animaux, billets de banque, or, argent ou pierres précieuses.'],
];

const FAQ: [string, string][] = [
  [
    'Un produit n’est pas dans la liste : comment savoir s’il passe ?',
    'Utilisez le formulaire « Vérifier un produit » ci-dessous avec le nom, le lien ou une photo. L’équipe CabaHub vérifie manuellement avant toute commande et vous répond sur WhatsApp.',
  ],
  [
    'Pourquoi certains produits sont acceptés en fret maritime mais refusés sur CabaHub ?',
    'Les micro-importateurs voyagent en avion : les règles de sûreté aérienne (batteries, liquides, aérosols, produits chimiques) s’ajoutent aux règles douanières algériennes.',
  ],
  [
    'Que se passe-t-il si un fournisseur livre un article interdit à l’importateur ?',
    'L’importateur vérifie le colis avant le départ. Si la marchandise contient un article interdit ou non déclaré, le transport est refusé et le retour au fournisseur reste à la charge du client.',
  ],
  [
    'Puis-je envoyer des liquides ou des cosmétiques ?',
    'Uniquement après accord préalable sur votre commande : les contenants doivent être neufs, scellés d’usine, non inflammables et en quantité compatible avec les limites aériennes.',
  ],
  [
    'Quelles quantités peut-on importer via CabaHub ?',
    'CabaHub est conçu pour les petites et moyennes quantités adaptées au transport par micro-importateur (du colis de 1 kg jusqu’à la capacité disponible sur un ou plusieurs départs).',
  ],
];

export default async function AllowedGoodsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [user, sp] = await Promise.all([getUser(), searchParams]);

  return (
    <div className="bg-canvas">
      <PublicHeader loggedIn={!!user} />
      <JsonLd data={faqLd(FAQ)} />
      <JsonLd
        data={breadcrumbLd([
          ['Accueil', '/'],
          ['Marchandises autorisées et interdites', '/marchandises-autorisees'],
        ])}
      />

      <section className="bg-ink text-white">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
          <nav className="text-xs text-white/60" aria-label="Fil d’Ariane">
            <Link href="/" className="hover:text-white">Accueil</Link> › Marchandises autorisées et interdites
          </nav>
          <h1 className="h-display mt-3 max-w-3xl text-3xl sm:text-5xl">
            Que pouvez-vous importer avec CabaHub ?
          </h1>
          <p className="mt-4 max-w-2xl text-white/75">
            Nos micro-importateurs voyagent en avion sous statut légal jusqu’en Algérie. Pour éviter tout blocage à l’aéroport ou en douane,
            voici les règles applicables à vos colis et achats.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 text-sm">
            <a href="#autorisees" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2 font-semibold text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-emerald-500/30">
              <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden /> Autorisées
            </a>
            <a href="#conditions" className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 px-4 py-2 font-semibold text-amber-200 ring-1 ring-amber-300/30 hover:bg-amber-400/30">
              <AlertTriangle className="h-4 w-4" strokeWidth={2} aria-hidden /> Sous conditions
            </a>
            <a href="#refusees" className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/20 px-4 py-2 font-semibold text-red-200 ring-1 ring-red-400/30 hover:bg-red-500/30">
              <Ban className="h-4 w-4" strokeWidth={2} aria-hidden /> Strictement refusées
            </a>
            <a href="#verifier" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-semibold text-brand-700 hover:bg-brand-50">
              <ShieldCheck className="h-4 w-4" strokeWidth={2} aria-hidden /> Vérifier un produit
            </a>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:py-10">
        <section id="autorisees" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
          <div className="flex items-center gap-2.5 text-emerald-700">
            <CheckCircle2 className="h-6 w-6 shrink-0" strokeWidth={2} aria-hidden />
            <h2 className="h-display text-2xl text-ink">1. Marchandises autorisées</h2>
          </div>
          <p className="muted mt-2">
            Ces catégories sont acceptées en « Transport seul » comme en « Achat + transport », dans la limite du poids réservé sur le départ.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {ALLOWED.map(([title, desc]) => (
              <div key={title} className="rounded-xl bg-emerald-50/60 p-4 ring-1 ring-emerald-200/80">
                <div className="font-semibold text-ink">{title}</div>
                <p className="mt-1 text-sm text-ink-soft">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="conditions" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
          <div className="flex items-center gap-2.5 text-amber-700">
            <AlertTriangle className="h-6 w-6 shrink-0" strokeWidth={2} aria-hidden />
            <h2 className="h-display text-2xl text-ink">2. Marchandises acceptées sous conditions</h2>
          </div>
          <p className="muted mt-2">
            Ces produits demandent une validation préalable par CabaHub (quantité, fiche technique ou conditionnement) avant confirmation de la commande.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {CONDITIONAL.map(([title, desc]) => (
              <div key={title} className="rounded-xl bg-amber-50/70 p-4 ring-1 ring-amber-200/90">
                <div className="font-semibold text-ink">{title}</div>
                <p className="mt-1 text-sm text-ink-soft">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="refusees" className="scroll-mt-28 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
          <div className="flex items-center gap-2.5 text-red-700">
            <Ban className="h-6 w-6 shrink-0" strokeWidth={2} aria-hidden />
            <h2 className="h-display text-2xl text-ink">3. Marchandises strictement refusées</h2>
          </div>
          <p className="muted mt-2">
            Aucun importateur CabaHub ne peut transporter ces articles. Toute commande contenant ces produits sera refusée ou annulée au contrôle.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {PROHIBITED.map(([title, desc]) => (
              <div key={title} className="rounded-xl bg-red-50/60 p-4 ring-1 ring-red-200/80">
                <div className="font-semibold text-ink">{title}</div>
                <p className="mt-1 text-sm text-ink-soft">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
          <div className="flex items-center gap-2.5 text-brand-600">
            <PackageCheck className="h-6 w-6 shrink-0" strokeWidth={2} aria-hidden />
            <h2 className="h-display text-2xl text-ink">Bonnes pratiques avant le dépôt</h2>
          </div>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-ink">
            <li><b>Décrivez précisément le contenu</b> lors de votre commande : pas de mention vague comme « divers » ou « cadeau ».</li>
            <li><b>Exigez un carton solide et scellé</b> auprès de votre fournisseur, avec votre code commande <span className="font-mono font-semibold">CB-xxxxx</span> bien visible.</li>
            <li><b>Retirez les emballages excessifs</b> si vous souhaitez optimiser le poids facturé, ou demandez le contrôle avant le vol.</li>
            <li><b>En cas de doute</b>, utilisez le formulaire <a href="#verifier" className="link">Vérifier un produit</a> ci-dessous : nous vérifions avant tout paiement.</li>
          </ul>
        </section>

        <section id="verifier" className="scroll-mt-28 grid gap-6 lg:grid-cols-[1fr_440px] lg:items-start">
          <div className="bg-brand-hero flex h-full flex-col justify-between rounded-2xl p-6 text-white sm:p-8">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Vérification manuelle gratuite
              </span>
              <h2 className="h-display mt-3 text-2xl sm:text-3xl">Un doute sur votre produit ?</h2>
              <p className="mt-2 text-white/85">
                Décrivez votre article, collez son lien ou joignez une photo : notre équipe vérifie manuellement s’il est autorisé au transport aérien et en douane, puis vous répond sur WhatsApp.
              </p>
              <ol className="mt-5 space-y-2.5 text-sm text-white/90">
                <li><b>1.</b> Vous envoyez le nom, le lien ou une capture du produit.</li>
                <li><b>2.</b> L’équipe CabaHub examine la conformité (douane & sûreté aérienne).</li>
                <li><b>3.</b> Vous recevez notre réponse (Autorisé, Sous conditions ou Refusé) sur WhatsApp.</li>
              </ol>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/voyages" className="rounded-xl bg-white/15 px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/25">
                Prochains départs
              </Link>
              <Link href="/demander" className="rounded-xl bg-white/15 px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/25">
                Demander un prix livré
              </Link>
            </div>
          </div>

          <div className="card p-6">
            <h3 className="h2 mb-3">Vérifier un produit</h3>
            <Flash sp={sp} />
            <form action={createProductVerification} className="space-y-3">
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
              <label className="block">
                <span className="label">Nom ou description du produit</span>
                <input name="title" className="input" placeholder="Ex. batterie externe 10 000 mAh, sérum 30 ml…" />
              </label>
              <label className="block">
                <span className="label">Lien du produit (facultatif)</span>
                <input name="url" type="url" className="input" placeholder="https://…" />
              </label>
              <label className="block">
                <span className="label">Photo ou capture (facultatif)</span>
                <input type="file" name="photo" accept="image/*" className="input" />
              </label>
              <label className="block">
                <span className="label">Précisions (facultatif)</span>
                <textarea name="details" rows={2} className="input" placeholder="Quantité, présence de liquide ou batterie, emballage…" />
              </label>
              <label className="block">
                <span className="label">Nom et prénom</span>
                <input name="name" required defaultValue={user?.full_name || user?.company || ''} className="input" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label">Téléphone WhatsApp</span>
                  <input name="phone" required type="tel" defaultValue={(user?.phone ?? '').replace('+213', '0')} className="input" placeholder="0555 12 34 56" />
                </label>
                <label className="block">
                  <span className="label">Wilaya</span>
                  <select name="wilaya" className="input" defaultValue={user?.wilaya ?? ''}>
                    <option value="">Choisir…</option>
                    {WILAYAS.map((w) => <option key={w}>{w}</option>)}
                  </select>
                </label>
              </div>
              <SubmitButton className="btn-primary w-full py-3" pendingText="Envoi…">Vérifier un produit</SubmitButton>
              <p className="text-center text-xs text-ink-soft">Gratuit · Sans engagement · Réponse manuelle de l’équipe CabaHub</p>
            </form>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 sm:p-7">
          <div className="flex items-center gap-2.5 text-brand-600">
            <HelpCircle className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden />
            <h2 className="h-display text-2xl text-ink">Questions fréquentes</h2>
          </div>
          <div className="mt-3 divide-y divide-slate-200">
            {FAQ.map(([q, a]) => (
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
      </main>
      <PublicFooter />
    </div>
  );
}
