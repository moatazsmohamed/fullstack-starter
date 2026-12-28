import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { localeInfo } from '@/lib/localization';
import { publicMetadata } from '@/lib/site-metadata';
import '../globals.css';

export const metadata: Metadata = publicMetadata('en');

export default function EnglishLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={localeInfo.en.lang} dir={localeInfo.en.dir}>
      <body>{children}</body>
    </html>
  );
}
