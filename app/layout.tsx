import './globals.css';
import './game.css';
import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'MuséArcade | Le casse-briques de 2006 à 2046',
  description: 'Quarante ans de réussites humaines, une salle par décennie. Chaque niveau du casse-briques traverse dix ans.',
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
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="fr"><head><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Space+Grotesk:wght@500;600;700&display=swap" /></head><body>{children}</body></html>; }
