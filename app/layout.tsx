import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import { FileCompressor } from '@/components/FileCompressor';
import { MetaPixel } from '@/components/MetaPixel';
import { Analytics } from '@/components/Analytics';
import { getMetaConfig } from '@/lib/meta';
import { ViewAsBanner } from '@/components/ViewAsBanner';
import { cookies } from 'next/headers';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.cabahub2b.com'),
  title: {
    default: 'CabaHub B2B : importer de Chine en Algérie, achat et transport au kilo',
    template: '%s | CabaHub B2B',
  },
  description:
    'Importez de Chine, Turquie et Dubaï vers l’Algérie sans conteneur : achat chez des fournisseurs vérifiés (Alibaba, 1688, Made-in-China) et transport de colis au kilo par des micro-importateurs. Prix fixe en dinars, livraison dans les 58 wilayas.',
  applicationName: 'CabaHub B2B',
  keywords: [
    'importer de Chine en Algérie', 'transport colis Chine Algérie', 'fret Chine Algérie au kilo', 'micro-importateur Algérie',
    'acheter sur Alibaba depuis l’Algérie', 'achat 1688 Algérie', 'import Turquie Algérie', 'Dubaï Algérie colis', 'matières premières Algérie',
    'grossiste Chine Algérie', 'cabas', 'CabaHub',
  ],
  icons: { icon: '/mascotte.png', apple: '/mascotte.png' },
  openGraph: {
    type: 'website',
    locale: 'fr_DZ',
    siteName: 'CabaHub B2B',
    title: 'CabaHub B2B : importer de Chine en Algérie, sans conteneur',
    description: 'Achat chez des fournisseurs vérifiés et transport au kilo par des micro-importateurs. Prix fixe en dinars, livré en Algérie.',
    images: [{ url: '/mascotte.png', alt: 'CabaHub B2B' }],
  },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export const viewport: Viewport = { themeColor: '#1463f3', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const meta = await getMetaConfig();
  const viewing = !!(await cookies()).get('cabahub_viewas');
  return (
    <html lang="fr">
      <body>
        {viewing && <ViewAsBanner />}
        {children}
        <FileCompressor />
        {meta.pixelId && !viewing && <MetaPixel pixelId={meta.pixelId} />}
        {!viewing && <Analytics />}
      </body>
    </html>
  );
}
