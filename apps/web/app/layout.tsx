import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/plus-jakarta-sans';
import Shell from '@/components/Shell';
import './globals.css';


export const metadata: Metadata = {
  title: 'Pantry Pilot — smart pantry & grocery manager',
  description: 'Track pantry lots and expiries, predict restocks, build grocery lists from recipes, scan barcodes and receipts, and share it all with your household.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'Pantry Pilot', statusBarStyle: 'default' },
};

export const viewport: Viewport = { themeColor: '#1B4D30', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-paper font-sans text-ink antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
