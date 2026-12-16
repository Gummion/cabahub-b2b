'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

/** Pages privées (espaces, admin) : pas de pixel, sauf pour signaler une conversion qui vient d’y aboutir (?px=…). */
const PRIVATE = /^\/(admin|importateur|voyages-gestion|espace|commandes|notifications|profil|premiere-connexion|mes-|client|voir-en-tant)/;
const CONVERSIONS = ['Purchase', 'CompleteRegistration', 'Lead'];

/** Lit la conversion à signaler dans l’adresse (?px=Purchase&pxid=order-12&pxv=35000&pxc=P-3). */
function conversionFromUrl() {
  if (typeof window === 'undefined') return null;
  const sp = new URLSearchParams(window.location.search);
  const name = sp.get('px');
  if (!name || !CONVERSIONS.includes(name)) return null;
  return { name, id: sp.get('pxid') ?? '', value: Number(sp.get('pxv') ?? 0) || 0, content: sp.get('pxc') ?? '' };
}

/** Pixel Meta unique pour tout le site : chargé sur les pages publiques, et sur une page privée seulement le temps d’une conversion. */
export function MetaPixel({ pixelId }: { pixelId: string }) {
  const path = usePathname() ?? '/';
  const first = useRef(true);
  const [conv, setConv] = useState<ReturnType<typeof conversionFromUrl>>(null);
  useEffect(() => setConv(conversionFromUrl()), [path]);
  const isPrivate = PRIVATE.test(path);
  const enabled = !isPrivate || !!conv;

  // PageView à chaque changement de page (la première est envoyée par le code d’initialisation)
  useEffect(() => {
    if (!enabled || isPrivate) return;
    if (first.current) {
      first.current = false;
      return;
    }
    window.fbq?.('track', 'PageView');
  }, [path, enabled, isPrivate]);

  // Conversion signalée par l’adresse : envoyée une fois, puis retirée de l’adresse
  useEffect(() => {
    if (!conv) return;
    import('@/lib/analytics').then(({ analyticsEvent }) => analyticsEvent(conv.name, { value: conv.value, currency: 'DZD', content_ids: conv.content ? [conv.content] : [], event_id: conv.id }));
    let tries = 0;
    const fire = async () => {
      if (!window.__cabahubPixel) {
        if (tries++ < 40) setTimeout(fire, 250);
        return;
      }
      const { trackOnce } = await import('@/lib/track');
      const params: Record<string, unknown> = conv.name === 'Purchase' ? { value: conv.value, currency: 'DZD', content_type: 'product', content_ids: conv.content ? [conv.content] : [] } : { currency: 'DZD', value: conv.value };
      trackOnce(conv.id || `${conv.name}-${path}`, conv.name, params, conv.id || undefined, false, true);
      const u = new URL(window.location.href);
      ['px', 'pxid', 'pxv', 'pxc'].forEach((k) => u.searchParams.delete(k));
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
    };
    fire();
  }, [conv, path]);

  // Clics vers WhatsApp ou le téléphone : événement « Contact »
  useEffect(() => {
    if (!enabled) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const h = a.getAttribute('href') ?? '';
      if (/^(https?:\/\/(wa\.me|api\.whatsapp\.com)|tel:|whatsapp:)/i.test(h)) {
        import('@/lib/track').then(({ track }) => track('Contact', { content_name: /tel:/.test(h) ? 'Téléphone' : 'WhatsApp', content_category: path }, undefined, false));
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [enabled, path]);

  if (!enabled) return null;
  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');${isPrivate ? '' : "fbq('track','PageView');"}window.__cabahubPixel=true;`}
      </Script>
      {!isPrivate && (
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img height="1" width="1" style={{ display: 'none' }} alt="" src={`https://www.facebook.com/tr?id=${pixelId}&ev=PageView&noscript=1`} />
        </noscript>
      )}
    </>
  );
}

/** Déclenche un événement une fois à l’affichage (page produit, page voyage, confirmation de commande…). */
export function TrackEvent({ name, params, eventId, onceKey, viaServer = true }: { name: string; params: Record<string, unknown>; eventId?: string; onceKey?: string; viaServer?: boolean }) {
  useEffect(() => {
    // Statistiques internes tout de suite (une seule fois par clé), puis Meta dès que le pixel est prêt.
    let fresh = true;
    if (onceKey) {
      try {
        const k = 'cbh_an_' + onceKey;
        fresh = !sessionStorage.getItem(k);
        sessionStorage.setItem(k, '1');
      } catch {
        /* stockage indisponible */
      }
    }
    if (fresh) import('@/lib/analytics').then(({ analyticsEvent }) => analyticsEvent(name, { ...params, event_id: eventId }));
    let tries = 0;
    const fire = async () => {
      if (!window.__cabahubPixel) {
        if (tries++ < 40) setTimeout(fire, 250);
        return;
      }
      const { track, trackOnce } = await import('@/lib/track');
      if (onceKey) trackOnce(onceKey, name, params, eventId, viaServer, true);
      else track(name, params, eventId, viaServer, true);
    };
    fire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
