'use client';
import { useEffect, useState } from 'react';

/** Pendant « Voir en tant que », bloque les envois de formulaires (sauf recherches GET) et l’explique. */
export function ViewAsGuard() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onSubmit = (e: Event) => {
      const f = e.target as HTMLFormElement | null;
      if (!f || f.tagName !== 'FORM') return;
      const method = (f.getAttribute('method') ?? 'get').toLowerCase();
      const isAction = (f.getAttribute('action') ?? '').startsWith('javascript:') || !!f.querySelector('input[name^="$ACTION"]');
      if (method === 'get' && !isAction) return; // recherches et filtres : autorisés
      e.preventDefault();
      e.stopPropagation();
      setShown(true);
      window.setTimeout(() => setShown(false), 4000);
    };
    document.addEventListener('submit', onSubmit, true);
    return () => document.removeEventListener('submit', onSubmit, true);
  }, []);
  if (!shown) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-4 z-[60] mx-auto max-w-md rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-2xl">
      👁 Lecture seule : vous voyez le site en tant qu’un autre compte, rien n’a été envoyé. Quittez ce mode pour agir.
    </div>
  );
}
