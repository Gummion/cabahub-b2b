import { Row } from '@/lib/db';

/** Renders the admin-configured profile fields for a role. */
export function ProfileFields({ rules, user }: { rules: Row[]; user?: Row | null }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {rules.map((r) => {
        const val = user ? (user[r.field_key] ?? user.extra?.[r.field_key] ?? '') : '';
        return (
          <label key={r.id} className={r.field_type === 'file' ? 'block' : 'block'}>
            <span className="label">
              {r.label} {r.required ? <span className="text-red-600">*</span> : <span className="text-xs font-normal text-ink-soft">(facultatif)</span>}
            </span>
            {r.field_type === 'file' ? (
              <>
                <input type="file" name={r.field_key} accept="image/*,application/pdf" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-brand-700" />
                {val ? <span className="hint block">Fichier déjà envoyé. Choisissez-en un autre pour le remplacer.</span> : null}
              </>
            ) : (
              <input
                name={r.field_key}
                defaultValue={String(val)}
                type={r.field_key === 'email' ? 'email' : 'text'}
                className="input"
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
