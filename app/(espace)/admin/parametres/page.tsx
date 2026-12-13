import { addField, saveSettings, toggleField } from '@/app/actions/admin';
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
  const [settings, fields] = await Promise.all([qp('SELECT * FROM settings ORDER BY key'), qp('SELECT * FROM field_rules ORDER BY role, sort, id')]);
  return (
    <>
      <PageHeader title="Paramètres et champs" />
      <Flash sp={sp} />
      <div className="space-y-6">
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
