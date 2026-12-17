'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled page error:', error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-canvas px-4 py-16">
      <div className="card w-full max-w-md space-y-4 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-700">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="h1">Une erreur est survenue</h1>
        <p className="text-sm text-ink-soft">
          Le chargement de cette page a échoué momentanément. Réessayez ou revenez à l’accueil.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button type="button" onClick={reset} className="btn-primary">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Réessayer
          </button>
          <Link href="/" className="btn-secondary">Accueil</Link>
        </div>
      </div>
    </main>
  );
}
