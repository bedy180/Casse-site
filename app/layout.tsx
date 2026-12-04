import './globals.css';
import './game.css';
import type { Metadata, Viewport } from 'next';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#000000',
};

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://musearcade.vercel.app');

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'MuséArcade | Le casse-briques de 2006 à 2046',
  description: 'Un casse-briques 3D : une année par niveau, de 2007 à 2046. Brise les inventions et les mots qui racontent leur histoire.',
  icons: { icon: '/musearcade.svg', apple: '/musearcade.svg' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'MuséArcade' },
  openGraph: {
    type: 'website',
    title: 'MuséArcade',
    description: 'Le musée des réussites de l’Humanité, de 2006 à 2046, à jouer en casse-briques.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'MuséArcade — Casse-briques 3D de 2006 à 2046' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MuséArcade',
    description: 'Le musée des réussites de l’Humanité, de 2006 à 2046, à jouer en casse-briques.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Epilogue:wght@400..700&family=JetBrains+Mono:wght@400..500&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
