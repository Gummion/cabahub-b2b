import { PublicFooter, PublicHeader } from '@/components/brand';
import { getUser } from '@/lib/auth';

export const metadata = { title: 'Confidentialité et cookies' };

export default async function Privacy() {
  const user = await getUser();
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader loggedIn={!!user} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-sm leading-relaxed">
        <h1 className="text-3xl font-extrabold">Confidentialité et cookies</h1>
        <section className="card space-y-2 p-6">
          <h2 className="h2">Les données que nous utilisons</h2>
          <p>Pour traiter une commande, CabaHub utilise votre nom, votre téléphone, votre wilaya et le contenu de la commande. Ces informations servent à vous appeler pour confirmer, à organiser l’achat et le transport, et à vous remettre la marchandise. Les coordonnées ne sont jamais transmises à un importateur ou à un fournisseur sans l’accord de CabaHub.</p>
        </section>
        <section className="card space-y-2 p-6">
          <h2 className="h2">Statistiques de fréquentation (CabaHub)</h2>
          <p>Pour améliorer le site, CabaHub mesure lui-même les pages consultées, le temps passé, la source de la visite (lien de campagne, site d’origine), le type d’appareil et la ville approximative. Le visiteur est identifié par un numéro aléatoire conservé dans son navigateur : nous n’enregistrons ni adresse IP, ni nom, ni téléphone pour ces statistiques, sauf si vous êtes connecté à votre compte. Ces données restent chez CabaHub et sont effacées au bout de 13 mois.</p>
          <h2 className="h2">Mesure d’audience et publicité (Meta)</h2>
          <p>Sur les pages publiques (accueil, produits, voyages, commande), nous utilisons le pixel Meta et l’API Conversions de Meta (Facebook, Instagram) pour mesurer l’efficacité de nos publicités et les montrer aux personnes intéressées. Sont transmis : les pages et produits consultés, le début et l’envoi d’une commande avec son montant, et, sous forme chiffrée et irréversible, votre téléphone, votre prénom, votre nom et votre wilaya.</p>
          <p>Aucune donnée n’est transmise depuis les espaces privés (comptes clients, importateurs, administration). Vous pouvez limiter la publicité personnalisée dans les paramètres de votre compte Facebook ou Instagram (« Préférences publicitaires »), ou bloquer les cookies tiers dans votre navigateur.</p>
        </section>
        <section className="card space-y-2 p-6">
          <h2 className="h2">Vos droits</h2>
          <p>Vous pouvez demander l’accès, la correction ou la suppression de vos données en écrivant à CabaHub depuis votre espace ou sur WhatsApp.</p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
