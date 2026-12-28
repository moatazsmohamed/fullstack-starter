import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { copy, localeInfo } from '@/lib/localization';
import '../globals.css';

export const metadata: Metadata = {
  title: copy.ar.pageTitle,
  description: copy.ar.pageDescription,
};

export default function ArabicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={localeInfo.ar.lang} dir={localeInfo.ar.dir}>
      <body>{children}</body>
    </html>
  );
}
