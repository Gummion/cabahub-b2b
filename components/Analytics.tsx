'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { analyticsLeave, analyticsPageview } from '@/lib/analytics';

const SKIP = /^\/(admin|voir-en-tant|api)/;

/** Page vue à chaque changement de page, et temps passé quand on la quitte. */
export function Analytics() {
  const path = usePathname() ?? '/';
  const start = useRef(Date.now());
  const prev = useRef<string | null>(null);
  useEffect(() => {
    if (SKIP.test(path)) return;
    const ref = prev.current ? location.origin + prev.current : document.referrer;
    analyticsPageview(path + (location.search.includes('q=') ? location.search : ''), ref);
    start.current = Date.now();
    const p = path;
    const onHide = () => {
      if (document.visibilityState === 'hidden') analyticsLeave(p, Date.now() - start.current);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      analyticsLeave(p, Date.now() - start.current);
      prev.current = p;
    };
  }, [path]);
  return null;
}
