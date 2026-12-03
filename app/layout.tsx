import './globals.css';
import './game.css';
import type { Metadata } from 'next';
export const metadata: Metadata = {
  title: 'Casse-site | Video Game Store',
  description: 'Browse indie games, try the arcade and place a demo order.',
  openGraph: {
    type: 'website',
    title: 'Casse-site Game Store',
    description: 'Browse games for PC and Mac and try the in-store arcade.',
    images: [{ url: '/gaming/1493711662062-fa541adb3fc8.webp', width: 960, height: 504, alt: 'Casse-site Game Store offer' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Casse-site Game Store',
    description: 'Browse games for PC and Mac and try the in-store arcade.',
    images: ['/gaming/1493711662062-fa541adb3fc8.webp'],
  },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><head><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Space+Grotesk:wght@500;600;700&display=swap" /></head><body>{children}</body></html>; }
