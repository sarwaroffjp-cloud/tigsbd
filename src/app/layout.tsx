import type { Metadata } from 'next';
import './globals.css';
import './enhancements.css';
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://tigsbd.vercel.app'),
  title: { default: 'TIGSBD — Everyday, elevated.', template: '%s | TIGSBD' },
  description: 'Discover considered everyday essentials in electronics, fashion, home and beauty. TIGSBD, a marketplace made for Bangladesh.',
  icons: { icon:'/logo.jpeg', apple:'/logo.jpeg' },
  openGraph: { title:'TIGSBD — Everyday, elevated.', description:'Thoughtful finds. Everyday prices. Made for Bangladesh.', images:['/logo.jpeg'], locale:'en_BD', type:'website' },
};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>) { return <html lang="en"><body>{children}</body></html>; }
