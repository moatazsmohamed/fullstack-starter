'use client';

import { useState } from 'react';
import type { Locale } from '@/lib/localization';
import { detailCopy } from '@/lib/resource-detail';
import styles from './resource-detail.module.css';

export function ResourceShare({ locale, path }: { locale: Locale; path: string }) {
  const copy = detailCopy[locale];
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <div className={styles.shareActions}>
      <button type="button" onClick={copyLink}>
        {copy.copy}
      </button>
      <a href={path}>{copy.direct}</a>
      <p role="status">
        {status === 'copied' ? copy.copied : status === 'failed' ? copy.copyFailed : copy.manual}
      </p>
      <noscript>
        <p>{copy.manual}</p>
      </noscript>
    </div>
  );
}
