import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/img/'],
        disallow: [
          '/admin', '/client', '/importateur', '/voyages-gestion', '/espace', '/commandes', '/notifications', '/profil',
          '/premiere-connexion', '/suivi/', '/commande-envoyee/', '/voir-en-tant/', '/recherche', '/api/',
        ],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
