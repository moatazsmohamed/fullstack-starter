import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { localeInfo } from '@/lib/localization';
import { publicMetadata } from '@/lib/site-metadata';
import '../globals.css';

export const metadata: Metadata = publicMetadata('ar');

export default function ArabicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={localeInfo.ar.lang} dir={localeInfo.ar.dir}>
      <body>{children}</body>
    </html>
  );
}
