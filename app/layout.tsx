import './globals.css';
import './game.css';
import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'MuséArcade | Le casse-briques de 2006 à 2046',
  description: 'Un casse-briques 3D : une année par niveau, de 2007 à 2046. Brise les inventions et les mots qui racontent leur histoire.',
  icons: { icon: '/musearcade.svg' },
  openGraph: {
    type: 'website',
    title: 'MuséArcade',
    description: 'Le musée des réussites de l’Humanité, de 2006 à 2046, à jouer en casse-briques.',
  },
  twitter: {
    card: 'summary',
    title: 'MuséArcade',
    description: 'Le musée des réussites de l’Humanité, de 2006 à 2046, à jouer en casse-briques.',
  },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="fr"><head><meta name="theme-color" content="#000000" /><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Epilogue:wght@400..700&family=JetBrains+Mono:wght@400..500&display=swap" /></head><body>{children}</body></html>; }
