'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useRef } from 'react';

/** Pages privées (espaces, admin) : jamais de pixel. */
const PRIVATE = /^\/(admin|importateur|voyages-gestion|espace|commandes|notifications|profil|premiere-connexion|mes-|client)/;

/** Pixel Meta unique pour tout le site, chargé seulement sur les pages publiques. */
export function MetaPixel({ pixelId }: { pixelId: string }) {
  const path = usePathname() ?? '/';
  const first = useRef(true);
  const enabled = !PRIVATE.test(path);
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    window.__cabahubPixel = true;
    if (first.current) {
      first.current = false;
      return; // la première page vue est envoyée par le code d’initialisation
    }
    window.fbq?.('track', 'PageView');
  }, [path, enabled]);
  if (!enabled) return null;
  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');window.__cabahubPixel=true;`}
    </Script>
  );
}

/** Déclenche un événement une fois à l’affichage (page produit, page voyage, confirmation de commande…). */
export function TrackEvent({ name, params, eventId, onceKey, viaServer = true }: { name: string; params: Record<string, unknown>; eventId?: string; onceKey?: string; viaServer?: boolean }) {
  useEffect(() => {
    let tries = 0;
    const fire = async () => {
      if (!window.__cabahubPixel) {
        if (tries++ < 20) setTimeout(fire, 250);
        return;
      }
      const { track, trackOnce } = await import('@/lib/track');
      if (onceKey) trackOnce(onceKey, name, params, eventId, viaServer);
      else track(name, params, eventId, viaServer);
    };
    fire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
