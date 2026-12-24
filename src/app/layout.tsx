import type { Metadata } from 'next';
import { connection } from 'next/server';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import '@/app/globals.css';
import { LanguageProvider } from '@/contexts/language_context';

export const metadata: Metadata = {
  title: 'iSunCloud',
  description: 'Decentralized Supercomputer Network',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Each document must use its own CSP nonce, including the first HTML response.
  await connection();
  return (
    <html lang="en">
      <body className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
