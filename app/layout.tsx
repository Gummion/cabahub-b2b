import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';
import { FileCompressor } from '@/components/FileCompressor';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.cabahub2b.com'),
  title: { default: 'CabaHub B2B — vos kilos de bagage, au prix juste', template: '%s · CabaHub B2B' },
  description:
    'CabaHub met en relation les boutiques et entreprises avec des micro-importateurs vérifiés qui voyagent : transport au kilo et achats à l’étranger, à prix fixes.',
  icons: { icon: '/mascotte.png', apple: '/mascotte.png' },
  openGraph: {
    title: 'CabaHub B2B',
    description: 'Transport au kilo et achats à l’étranger par des micro-importateurs vérifiés, à prix fixes.',
    images: ['/mascotte.png'],
  },
};

export const viewport: Viewport = { themeColor: '#1463f3', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        {children}
        <FileCompressor />
      </body>
    </html>
  );
}
