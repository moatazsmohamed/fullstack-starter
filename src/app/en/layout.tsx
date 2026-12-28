import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { copy, localeInfo } from '@/lib/localization';
import '../globals.css';

export const metadata: Metadata = {
  title: copy.en.pageTitle,
  description: copy.en.pageDescription,
};

export default function EnglishLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={localeInfo.en.lang} dir={localeInfo.en.dir}>
      <body>{children}</body>
    </html>
  );
}
