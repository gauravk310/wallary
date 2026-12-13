import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Wallary — WhatsApp Self-Bot',
  description: 'Connect WhatsApp via QR scanner and auto-reply Hi to self messages.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
