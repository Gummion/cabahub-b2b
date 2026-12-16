'use client';
import { analyticsEvent } from '@/lib/analytics';

/** Événements Meta envoyés depuis le navigateur (pixel) et doublés par le serveur (API Conversions), avec le même identifiant. */
declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    __cabahubPixel?: boolean;
  }
}

const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

export function track(name: string, params: Record<string, unknown> = {}, eventId = uid(), viaServer = true, skipAnalytics = false) {
  if (typeof window === 'undefined') return;
  // Statistiques internes : toujours, même si le pixel est bloqué
  if (!skipAnalytics) analyticsEvent(name, { ...params, event_id: eventId });
  if (!window.__cabahubPixel) return;
  const standard = ['ViewContent', 'InitiateCheckout', 'AddToCart', 'Purchase', 'Lead', 'Search', 'CompleteRegistration', 'Contact'];
  try {
    window.fbq?.(standard.includes(name) ? 'track' : 'trackCustom', name, params, { eventID: eventId });
  } catch {
    /* pixel bloqué */
  }
  if (!viaServer) return;
  try {
    const body = JSON.stringify({ name, params, eventId, url: location.href });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/meta/event', new Blob([body], { type: 'application/json' }));
    else fetch('/api/meta/event', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
  } catch {
    /* rien */
  }
}

/** Une seule fois par identifiant (rechargement de page, retour arrière). */
export function trackOnce(key: string, name: string, params: Record<string, unknown>, eventId?: string, viaServer = true, skipAnalytics = false) {
  try {
    const k = 'cbh_ev_' + key;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch {
    /* stockage indisponible */
  }
  track(name, params, eventId, viaServer, skipAnalytics);
}
