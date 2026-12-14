import { addField, saveMetaConfig, saveSettings, toggleField } from '@/app/actions/admin';
import { CopyBox } from '@/components/CopyBox';
import { getMetaConfig } from '@/lib/meta';
import { Badge, Flash, PageHeader, Section } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp, Row } from '@/lib/db';

export const metadata = { title: 'Paramètres et champs' };

function FieldTable({ rows, title }: { rows: Row[]; title: string }) {
  return (
    <Section title={title}>
      <p className="mb-3 text-sm text-ink-soft">Le téléphone et le nom de la société sont toujours obligatoires. Rendez obligatoire n’importe quel autre champ d’un clic : les comptes existants devront le compléter.</p>
      <table className="table">
        <thead><tr><th>Champ</th><th>Type</th><th>Affiché</th><th>Obligatoire</th><th></th></tr></thead>
        <tbody>
          {rows.map((f) => (
            <tr key={f.id} className={f.enabled ? '' : 'opacity-50'}>
              <td>{f.label}{!f.builtin && <Badge tone="violet">ajouté</Badge>}</td>
              <td className="text-xs">{f.field_type === 'file' ? 'Fichier' : 'Texte'}</td>
              <td>
                <form action={toggleField}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="what" value="enabled" />
                  <button className={`relative h-6 w-11 rounded-full transition ${f.enabled ? 'bg-brand-600' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${f.enabled ? 'left-[22px]' : 'left-0.5'}`} /></button>
                </form>
              </td>
              <td>
                <form action={toggleField}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="what" value="required" />
                  <button className={`relative h-6 w-11 rounded-full transition ${f.required ? 'bg-red-500' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${f.required ? 'left-[22px]' : 'left-0.5'}`} /></button>
                </form>
              </td>
              <td>
                {!f.builtin && (
                  <form action={toggleField}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="what" value="delete" /><button className="btn-ghost btn-sm">Supprimer</button></form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

export default async function Parametres({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  await requireAdmin();
  const [settings, fields, meta] = await Promise.all([qp('SELECT * FROM settings ORDER BY key'), qp('SELECT * FROM field_rules ORDER BY role, sort, id'), getMetaConfig()]);
  return (
    <>
      <PageHeader title="Paramètres et champs" />
      <Flash sp={sp} />
      <div className="space-y-6">
        <Section title="Meta (Facebook et Instagram)">
          <form action={saveMetaConfig} className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">ID du pixel</span><input name="meta_pixel_id" defaultValue={meta.pixelId} inputMode="numeric" className="input" placeholder="123456789012345" /><span className="hint">Gestionnaire d’événements › votre pixel › Paramètres. Vide = pixel désactivé.</span></label>
            <label className="block"><span className="label">Code d’événements de test (facultatif)</span><input name="meta_test_event_code" defaultValue={meta.testCode} className="input" placeholder="TEST12345" /><span className="hint">Pour vérifier dans l’onglet « Tester les événements ». Videz-le ensuite.</span></label>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 text-sm">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.pixelId ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>Pixel {meta.pixelId ? 'actif' : 'inactif'}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.capi ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>API Conversions {meta.capi ? 'active' : process.env.META_CAPI_TOKEN ? 'en attente du pixel' : 'jeton manquant'}</span>
              <button className="btn-primary btn-sm ml-auto">Enregistrer</button>
            </div>
          </form>
          <div className="mt-4 grid gap-4 text-sm lg:grid-cols-2">
            <div className="space-y-2">
              <div className="font-semibold">Ce qui est envoyé à Meta</div>
              <ul className="list-disc space-y-1 pl-5 text-ink-soft">
                <li><b>ViewContent</b> : page produit (<code>P-12</code>) ou page voyage (<code>V-5</code>), avec le prix en DZD.</li>
                <li><b>InitiateCheckout</b> : le client commence à remplir la commande.</li>
                <li><b>Purchase</b> : commande envoyée (montant total en DZD, numéro CB-…).</li>
                <li><b>CommandeConfirmee</b> : commande confirmée par CabaHub après l’appel. Optimisez vos publicités sur cet événement (conversion personnalisée).</li>
                <li><b>Lead</b> : demande de prix par lien produit.</li>
              </ul>
              <p className="text-ink-soft">Jamais sur les espaces privés (admin, importateurs, comptes clients). Le téléphone et le nom sont envoyés chiffrés (SHA-256) par le serveur.</p>
            </div>
            <div className="space-y-3">
              <CopyBox label="Flux du catalogue (Commerce Manager › Catalogue › Sources de données › Flux programmé)" text="https://www.cabahub2b.com/api/meta/catalogue" rows={1} />
              <p className="text-ink-soft">Jeton de l’API Conversions : à créer dans le Gestionnaire d’événements, puis à enregistrer dans Vercel (Settings › Environment Variables) sous le nom <code>META_CAPI_TOKEN</code>. Il n’est jamais stocké en base ni affiché ici.</p>
            </div>
          </div>
        </Section>
        <Section title="Réglages généraux">
          <form action={saveSettings} className="grid gap-4 sm:grid-cols-2">
            {settings.map((s) => (
              <label key={s.key} className="block">
                <span className="label">{s.label}</span>
                <input name={s.key} defaultValue={String(Number(s.value))} className="input" inputMode="decimal" />
              </label>
            ))}
            <div className="sm:col-span-2"><button className="btn-primary">Enregistrer</button></div>
          </form>
        </Section>
        <div className="grid gap-6 xl:grid-cols-2">
          <FieldTable rows={fields.filter((f) => f.role === 'client')} title="Champs du profil client" />
          <FieldTable rows={fields.filter((f) => f.role === 'importer')} title="Champs du profil importateur" />
        </div>
        <Section title="Ajouter un champ">
          <form action={addField} className="grid gap-3 sm:grid-cols-[1fr_160px_140px_auto_auto]">
            <input name="label" placeholder="Nom du champ (ex. Numéro de carte fidélité)" className="input" />
            <select name="role" className="input"><option value="client">Client</option><option value="importer">Importateur</option></select>
            <select name="type" className="input"><option value="text">Texte</option><option value="file">Fichier</option></select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" /> Obligatoire</label>
            <button className="btn-primary">Ajouter</button>
          </form>
        </Section>
      </div>
    </>
  );
}
