'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Paperclip } from 'lucide-react';

const QUICK: Record<string, string[]> = {
  importer: [
    'Bien reçu, je m’en occupe.',
    'Je suis chez le fournisseur.',
    'Article indisponible : acceptez-vous un remplacement ?',
    'Voici la photo de l’article.',
    'Achat fait, ticket ajouté.',
    'Pouvez-vous préciser taille / couleur ?',
  ],
  client: [
    'Merci, c’est parfait.',
    'Pouvez-vous m’envoyer une photo ?',
    'Oui, j’accepte le remplacement.',
    'Non, pas de remplacement.',
    'Quand arrivez-vous ?',
  ],
  admin: ['Bonjour, ici l’équipe CabaHub.', 'Merci de passer par la messagerie CabaHub.', 'Nous vérifions et revenons vers vous.'],
};

/** Rafraîchit la conversation toutes les 10 s tant que l’onglet est visible. */
export function ChatAutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const box = document.getElementById('messages');
    if (box) box.scrollTop = box.scrollHeight;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') && (a as HTMLInputElement).value) return; // ne pas gêner la saisie
      router.refresh();
    }, 10000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

export function ChatComposer({ action, orderId, role }: { action: (fd: FormData) => void; orderId: number; role: 'importer' | 'client' | 'admin' }) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <form action={action} className="mt-4 space-y-2">
      <input type="hidden" name="order_id" value={orderId} />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {QUICK[role].map((q) => (
          <button type="button" key={q} onClick={() => setText(q)} className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs hover:bg-brand-50">
            {q}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <textarea
          name="body"
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              (e.currentTarget.form as HTMLFormElement).requestSubmit();
            }
          }}
          placeholder="Votre message… (Entrée pour envoyer)"
          className="input min-h-[44px] flex-1 resize-y"
          autoComplete="off"
        />
        <button type="button" title="Joindre une photo ou un PDF" onClick={() => fileRef.current?.click()} className="btn-secondary h-11 px-3" aria-label="Joindre une photo ou un PDF"><Paperclip className="h-4 w-4" strokeWidth={1.85} aria-hidden /></button>
        <button className="btn-primary h-11">Envoyer</button>
      </div>
      <input ref={fileRef} type="file" name="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? '')} />
      {fileName && <div className="text-xs text-ink-soft">Pièce jointe : {fileName}</div>}
    </form>
  );
}
