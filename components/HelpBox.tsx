import { createHelpRequest } from '@/app/actions/help';
import { HELP_KINDS, HELP_STATUS } from '@/lib/selfbuy';

type Req = { id: number; kind: string; status: string; admin_note: string | null; created_at: string };

/** « Besoin d’aide ? » : le client demande à CabaHub de négocier, vérifier, traduire, l’aider à payer ou reprendre l’achat. */
export function HelpBox({ orderId, token, back, kinds, requests = [] }: { orderId?: number; token?: string; back: string; kinds?: string[]; requests?: Req[] }) {
  const list = (kinds ?? Object.keys(HELP_KINDS)).filter((k) => HELP_KINDS[k]);
  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <h3 className="text-lg font-bold">Besoin d’aide ? CabaHub s’en occupe</h3>
      <p className="muted mt-1 text-sm">Choisissez ce dont vous avez besoin : nous vous répondons sur WhatsApp et dans la messagerie de la commande.</p>
      <form action={createHelpRequest} className="mt-4 space-y-3">
        {orderId && <input type="hidden" name="order_id" value={orderId} />}
        {token && <input type="hidden" name="token" value={token} />}
        <input type="hidden" name="back" value={back} />
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((k, i) => (
            <label key={k} className="cursor-pointer">
              <input type="radio" name="kind" value={k} defaultChecked={i === 0} className="peer sr-only" required />
              <span className="block h-full rounded-xl p-3 text-sm ring-1 ring-slate-200 peer-checked:bg-brand-50 peer-checked:ring-2 peer-checked:ring-brand-600">
                <span className="font-semibold">{HELP_KINDS[k].label}</span>
                <span className="mt-0.5 block text-xs text-ink-soft">{HELP_KINDS[k].desc}</span>
              </span>
            </label>
          ))}
        </div>
        <textarea name="details" rows={2} maxLength={1000} className="input" placeholder="Précisez si besoin : prix visé, question, problème rencontré…" />
        <button className="btn-primary w-full">Demander l’aide de CabaHub</button>
      </form>
      {requests.length > 0 && (
        <ul className="mt-4 space-y-2 text-sm">
          {requests.map((r) => (
            <li key={r.id} className="rounded-lg bg-slate-50 p-2 ring-1 ring-slate-200">
              <b>{HELP_KINDS[r.kind]?.label ?? r.kind}</b> · <span className={r.status === 'done' ? 'text-emerald-700' : 'text-amber-700'}>{HELP_STATUS[r.status]}</span>
              {r.admin_note && <div className="text-ink-soft">CabaHub : {r.admin_note}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
