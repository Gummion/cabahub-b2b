'use client';

import { useEffect } from 'react';

const MAX_SIDE = 1800;
const MAX_TOTAL = 3.8 * 1024 * 1024; // marge sous la limite de 4 Mo par envoi
const pending = new WeakMap<HTMLInputElement, Promise<void>>();

async function shrink(f: File): Promise<File> {
  if (!f.type.startsWith('image/') || f.type === 'image/gif' || f.size < 500 * 1024) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return f; // format non lisible par le navigateur : on envoie l’original
  }
}

async function process(input: HTMLInputElement) {
  const files = Array.from(input.files ?? []);
  if (!files.length) return;
  const out = await Promise.all(files.map(shrink));
  if (out.every((f, i) => f === files[i])) return;
  const dt = new DataTransfer();
  out.forEach((f) => dt.items.add(f));
  input.files = dt.files;
}

function formSize(form: HTMLFormElement) {
  let s = 0;
  form.querySelectorAll<HTMLInputElement>('input[type=file]').forEach((i) => Array.from(i.files ?? []).forEach((f) => (s += f.size)));
  return s;
}

/** Réduit les photos avant l’envoi et bloque un envoi trop lourd avec un message clair. */
export function FileCompressor() {
  useEffect(() => {
    const onChange = (e: Event) => {
      const el = e.target as HTMLInputElement;
      if (el?.tagName !== 'INPUT' || el.type !== 'file') return;
      const p = process(el).finally(() => pending.delete(el));
      pending.set(el, p);
    };
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (form?.tagName !== 'FORM') return;
      const inputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[type=file]'));
      const waits = inputs.map((i) => pending.get(i)).filter(Boolean) as Promise<void>[];
      if (waits.length) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const submitter = (e as SubmitEvent).submitter as HTMLElement | null;
        Promise.all(waits).then(() => form.requestSubmit(submitter && form.contains(submitter) ? (submitter as HTMLButtonElement) : undefined));
        return;
      }
      if (formSize(form) > MAX_TOTAL) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert('Les fichiers joints sont trop lourds (4 Mo maximum au total). Retirez un fichier ou envoyez une photo plus légère.');
      }
    };
    document.addEventListener('change', onChange, true);
    window.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('change', onChange, true);
      window.removeEventListener('submit', onSubmit, true);
    };
  }, []);
  return null;
}
