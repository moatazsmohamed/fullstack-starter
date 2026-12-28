import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { copy, localeInfo, localizeResource, type Locale } from '@/lib/localization';
import { detailCopy, resourceDetailHref } from '@/lib/resource-detail';
import { getResourceBySlug, ResourceStoreUnavailableError } from '@/lib/resources';
import { ResourceShare } from './resource-share';
import styles from './resource-detail.module.css';

const loadResource = cache(async (slug: string) => {
  try {
    const resource = await getResourceBySlug(slug);
    return resource ? { kind: 'found' as const, resource } : { kind: 'missing' as const };
  } catch (error) {
    if (error instanceof ResourceStoreUnavailableError) return { kind: 'unavailable' as const };
    throw error;
  }
});

export async function detailMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const result = await loadResource(slug);
  const labels = detailCopy[locale];
  if (result.kind === 'missing') notFound();
  if (result.kind === 'unavailable') {
    return {
      title: labels.unavailableTitle,
      description: labels.unavailableDescription,
      robots: { index: false, follow: true },
    };
  }
  const resource = localizeResource(result.resource, locale);
  return {
    title: resource.title + ' | ' + copy[locale].brand,
    description: resource.description,
  };
}

export function ResourceNotFound({ locale }: { locale: Locale }) {
  const labels = detailCopy[locale];
  return (
    <main className={styles.shell}>
      <section className={styles.panel}>
        <h1>{labels.notFoundTitle}</h1>
        <p>{labels.notFoundDescription}</p>
        <Link className={styles.back} href={localeInfo[locale].home}>
          {labels.back}
        </Link>
      </section>
    </main>
  );
}

export async function ResourceDetailPage({ locale, slug }: { locale: Locale; slug: string }) {
  const result = await loadResource(slug);
  const labels = detailCopy[locale];
  if (result.kind === 'missing') notFound();
  if (result.kind === 'unavailable') {
    return (
      <main className={styles.shell}>
        <section className={styles.panel} role="status">
          <h1>{labels.unavailableTitle}</h1>
          <p>{labels.unavailableDescription}</p>
          <Link className={styles.back} href={localeInfo[locale].home}>
            {labels.back}
          </Link>
        </section>
      </main>
    );
  }

  const resource = localizeResource(result.resource, locale);
  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <nav className={styles.breadcrumb} aria-label={labels.breadcrumb}>
          <ol role="list">
            <li>
              <Link href={localeInfo[locale].home}>{labels.back}</Link>
            </li>
            <li
              aria-current="page"
              lang={localeInfo[resource.language].lang}
              dir={localeInfo[resource.language].dir}
            >
              <span aria-hidden="true">/ </span>
              <bdi>{resource.title}</bdi>
            </li>
          </ol>
        </nav>
        <nav className={styles.languages} aria-label={copy[locale].languageLabel}>
          <Link
            href={resourceDetailHref('ar', resource.slug)}
            lang="ar"
            hrefLang="ar"
            aria-current={locale === 'ar' ? 'page' : undefined}
          >
            العربية
          </Link>
          <Link
            href={resourceDetailHref('en', resource.slug)}
            lang="en"
            hrefLang="en"
            aria-current={locale === 'en' ? 'page' : undefined}
          >
            English
          </Link>
        </nav>
      </header>
      <article
        className={styles.panel}
        lang={localeInfo[resource.language].lang}
        dir={localeInfo[resource.language].dir}
      >
        <p className={styles.kicker} lang={locale} dir={localeInfo[locale].dir}>
          {labels.heading}
        </p>
        {resource.language !== locale && (
          <p className={styles.fallback} lang={locale} dir={localeInfo[locale].dir}>
            {copy[locale].fallback}
          </p>
        )}
        <h1>
          <bdi>{resource.title}</bdi>
        </h1>
        <p className={styles.description}>
          <bdi>{resource.description}</bdi>
        </p>
        <code lang="en" dir="ltr">
          {resource.slug}
        </code>
      </article>
      <section className={styles.panel} aria-labelledby="share-heading">
        <h2 id="share-heading">{labels.share}</h2>
        <ResourceShare locale={locale} path={resourceDetailHref(locale, resource.slug)} />
      </section>
    </main>
  );
}
