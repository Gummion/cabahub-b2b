'use client';

import { useState } from 'react';
import { Package } from 'lucide-react';

export function ProductGallery({ images, title }: { images: number[]; title: string }) {
  const [i, setI] = useState(0);
  if (!images.length)
    return <div className="grid aspect-square place-items-center rounded-2xl bg-slate-100 text-slate-400"><Package className="h-12 w-12" strokeWidth={1.5} aria-hidden /></div>;
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/img/${images[i]}`} alt={title} className="aspect-square w-full rounded-2xl bg-white object-contain ring-1 ring-slate-200" />
      {images.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {images.map((im, k) => (
            <button key={im} type="button" onClick={() => setI(k)} className={`shrink-0 rounded-lg ring-2 ${k === i ? 'ring-brand-500' : 'ring-transparent'}`} aria-label={`Photo ${k + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/img/${im}`} alt="" className="h-16 w-16 rounded-lg object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
