'use client';

/**
 * Statistiques propres au site : un identifiant de visiteur anonyme (aléatoire, sans nom ni téléphone),
 * une session (30 min d’inactivité), et des envois légers vers /api/a.
 */
const VID = 'cbh_vid';
const SID = 'cbh_sid';
const SID_TS = 'cbh_sid_ts';
const UTM = 'cbh_utm';
const rid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

function ids() {
  let vid = '';
  let sid = '';
  try {
    vid = localStorage.getItem(VID) || '';
    if (!vid) {
      vid = rid();
      localStorage.setItem(VID, vid);
    }
    const last = Number(sessionStorage.getItem(SID_TS) || localStorage.getItem(SID_TS) || 0);
    sid = sessionStorage.getItem(SID) || localStorage.getItem(SID) || '';
    if (!sid || Date.now() - last > 30 * 60 * 1000) {
      sid = rid();
      localStorage.removeItem(UTM);
    }
    sessionStorage.setItem(SID, sid);
    localStorage.setItem(SID, sid);
    localStorage.setItem(SID_TS, String(Date.now()));
  } catch {
    vid ||= 'anon';
    sid ||= 'anon-' + Date.now();
  }
  return { vid, sid };
}

/** Les UTM de l’arrivée restent attachés à toute la session. */
function utm() {
  try {
    const sp = new URLSearchParams(location.search);
    const fresh: Record<string, string> = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const v = sp.get(k);
      if (v) fresh[k] = v.slice(0, 120);
    }
    if (!fresh.utm_source && sp.get('fbclid')) fresh.utm_source = 'facebook';
    if (Object.keys(fresh).length) {
      localStorage.setItem(UTM, JSON.stringify(fresh));
      return fresh;
    }
    return JSON.parse(localStorage.getItem(UTM) || '{}');
  } catch {
    return {};
  }
}

function send(payload: Record<string, unknown>) {
  try {
    const body = JSON.stringify({ ...ids(), ...utm(), ...payload });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/a', new Blob([body], { type: 'application/json' }));
    else fetch('/api/a', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
  } catch {
    /* rien */
  }
}

export function analyticsPageview(path: string, ref: string) {
  send({ kind: 'pageview', path, ref, title: document.title.slice(0, 150) });
}
export function analyticsLeave(path: string, durationMs: number) {
  send({ kind: 'leave', path, duration_ms: Math.round(durationMs) });
}
export function analyticsEvent(name: string, props: Record<string, unknown> = {}) {
  send({ kind: 'event', name, path: location.pathname, props });
}
