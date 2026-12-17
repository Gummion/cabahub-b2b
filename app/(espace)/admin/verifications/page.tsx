import { updateProductVerification } from '@/app/actions/verifications';
import { DecisionButton } from '@/components/DecisionButton';
import { Badge, Empty, Flash, PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { qp } from '@/lib/db';
import { dt } from '@/lib/format';
import { ensureExtraSchema } from '@/lib/schema';
import { SITE_URL, waLink } from '@/lib/site';

export const metadata = { title: 'Vérifications produits' };

const ST: Record<string, [string, string]> = {
  new: ['En attente', 'amber'],
  allowed: ['Autorisé', 'green'],
  conditional: ['Sous conditions', 'blue'],
  refused: ['Refusé', 'red'],
};

function waMessage(r: Record<string, any>) {
  const label = r.title || r.url || 'votre produit';
  const note = r.admin_note ? ` ${r.admin_note}` : '';
  if (r.status === 'allowed') {
    return `Bonjour ${r.name}, ici CabaHub. Bonne nouvelle : « ${label} » est autorisé au transport.${note} Vous pouvez réserver un départ sur ${SITE_URL}/voyages`;
  }
  if (r.status === 'conditional') {
    return `Bonjour ${r.name}, ici CabaHub. Concernant « ${label} », le transport est possible sous conditions.${note} Répondez-nous ici pour confirmer les détails.`;
  }
  if (r.status === 'refused') {
    return `Bonjour ${r.name}, ici CabaHub. Après vérification, « ${label} » ne peut malheureusement pas être transporté.${note}`;
  }
  return `Bonjour ${r.name}, ici CabaHub. Nous avons bien reçu votre demande de vérification pour « ${label} » et nous l’examinons.`;
}

export default async function ProductVerifications({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  await ensureExtraSchema();
  const sp = await searchParams;
  const rows = await qp(
    `SELECT v.*, d.full_name AS decider_name, d.company AS decider_company
     FROM product_verifications v
     LEFT JOIN users d ON d.id = v.decided_by
     ORDER BY CASE v.status WHEN 'new' THEN 0 WHEN 'conditional' THEN 1 ELSE 2 END, v.created_at DESC
     LIMIT 200`,
  );

  return (
    <>
      <PageHeader
        title="Vérifications produits"
        subtitle="Demandes envoyées depuis « Marchandises autorisées ». Vérifiez manuellement si l’article peut voyager, notez votre réponse puis prévenez le client sur WhatsApp."
      />
      <Flash sp={sp} />
      {rows.length === 0 ? (
        <Empty title="Aucune vérification demandée">
          Les demandes envoyées depuis le formulaire « Vérifier un produit » apparaîtront ici.
        </Empty>
      ) : (
        <div className="grid gap-3">
          {rows.map((r) => {
            const [stLabel, stTone] = ST[r.status] ?? ['En attente', 'amber'];
            const wa = waLink(r.phone, waMessage(r));
            return (
              <div key={r.id} className={`card p-4 ${r.status === 'new' ? 'ring-2 ring-amber-300' : ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{r.title || 'Produit à vérifier'}</b>
                      <Badge tone={stTone}>{stLabel}</Badge>
                    </div>
                    {r.url && (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="link block truncate text-sm">
                        {r.url}
                      </a>
                    )}
                    <div className="text-sm text-ink-soft">
                      {r.name} · {r.phone} · {r.wilaya ?? '—'} · {dt(r.created_at)}
                    </div>
                    {r.details && <p className="text-sm text-ink">Précisions : {r.details}</p>}
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      {r.file_id && (
                        <a href={`/api/files/${r.file_id}`} target="_blank" rel="noopener noreferrer" className="link">
                          Photo jointe
                        </a>
                      )}
                      {r.decided_at && (
                        <span className="text-xs text-ink-soft">
                          Vérifié le {dt(r.decided_at)} par {r.decider_name || r.decider_company || 'CabaHub'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-whatsapp btn-sm">
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>

                <form action={updateProductVerification} className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <input
                    name="admin_note"
                    defaultValue={r.admin_note ?? ''}
                    placeholder="Note / motif ou condition (ex. flacons scellés, max 5 pièces…)"
                    className="input max-w-xl flex-1"
                  />
                  <DecisionButton value="allowed" className="btn-primary btn-sm">
                    Autoriser
                  </DecisionButton>
                  <DecisionButton value="conditional" className="btn-secondary btn-sm">
                    Sous conditions
                  </DecisionButton>
                  <DecisionButton value="refused" className="btn-danger btn-sm">
                    Refuser
                  </DecisionButton>
                </form>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
