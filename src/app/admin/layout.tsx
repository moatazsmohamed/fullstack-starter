import type { ReactNode } from 'react';
import '../globals.css';

// Keep the administration document Arabic regardless of the public locale.
export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
