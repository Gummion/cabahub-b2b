export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.cabahub2b.com';

/** Lien WhatsApp (wa.me) vers un numéro au format +213…, avec un message prérempli. */
export function waLink(phone: string | null | undefined, text: string) {
  const digits = (phone || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}
