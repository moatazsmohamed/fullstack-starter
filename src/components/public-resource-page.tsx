import Link from 'next/link';
import {
  listResources,
  ResourceStoreUnavailableError,
  type ResourceSummary,
} from '@/lib/resources';
import {
  copy,
  formatResourceCount,
  localizeResource,
  localeInfo,
  type Locale,
} from '@/lib/localization';
import styles from './public-resource-page.module.css';

const stack = ['Next.js', 'TypeScript', 'PostgreSQL', 'MIT'];

export async function PublicResourcePage({ locale }: { locale: Locale }) {
  const labels = copy[locale];
  let resources: ResourceSummary[] = [];
  let unavailable = false;

  try {
    resources = await listResources();
  } catch (error) {
    if (error instanceof ResourceStoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            ⟨/⟩
          </span>
          <span>
            <strong>{labels.brand}</strong>
            <small>{labels.tagline}</small>
          </span>
        </div>
        <nav className={styles.languages} aria-label={labels.languageLabel}>
          <Link
            href="/"
            lang="ar"
            hrefLang="ar"
            aria-current={locale === 'ar' ? 'page' : undefined}
          >
            العربية
          </Link>
          <Link
            href="/en"
            lang="en"
            hrefLang="en"
            aria-current={locale === 'en' ? 'page' : undefined}
          >
            English
          </Link>
        </nav>
      </header>

      <section className={styles.hero} aria-labelledby="page-title">
        <p className={styles.eyebrow}>{labels.eyebrow}</p>
        <h1 id="page-title">{labels.title}</h1>
        <p className={styles.intro}>{labels.intro}</p>
        <ul
          className={styles.stack}
          aria-label={locale === 'ar' ? 'التقنيات والترخيص' : 'Stack and license'}
        >
          {stack.map((item) => (
            <li key={item} lang="en" dir="ltr">
              {item}
            </li>
          ))}
        </ul>
        <div className={styles.metrics}>
          <div className={styles.metric}>
            <span>{labels.countLabel}</span>
            <strong>
              {unavailable
                ? labels.unavailableCount
                : formatResourceCount(resources.length, locale)}
            </strong>
          </div>
          <div className={styles.metric}>
            <span>{labels.directionLabel}</span>
            <strong lang="en" dir="ltr">
              {labels.direction}
            </strong>
          </div>
        </div>
      </section>

      <section aria-labelledby="resource-title" className={styles.resourceSection}>
        <div className={styles.sectionHeading}>
          <h2 id="resource-title">{labels.listHeading}</h2>
          <p>{labels.listIntro}</p>
        </div>
        {unavailable || resources.length === 0 ? (
          <p className={styles.empty} role="status">
            {unavailable ? labels.unavailable : labels.empty}
          </p>
        ) : (
          <div className={styles.grid}>
            {resources.map((entry) => {
              const resource = localizeResource(entry, locale);
              return (
                <article
                  className={styles.card}
                  key={resource.slug}
                  lang={localeInfo[resource.language].lang}
                  dir={localeInfo[resource.language].dir}
                >
                  {resource.language !== locale && (
                    <span className={styles.fallback} lang={locale} dir={localeInfo[locale].dir}>
                      {labels.fallback}
                    </span>
                  )}
                  <h3>
                    <bdi>{resource.title}</bdi>
                  </h3>
                  <p>
                    <bdi>{resource.description}</bdi>
                  </p>
                  <code lang="en" dir="ltr" className={styles.slug}>
                    {resource.slug}
                  </code>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className={styles.footer}>
        <h2>{labels.developerHeading}</h2>
        <p>{labels.developerIntro}</p>
        <div className={styles.links}>
          <a href="/api/resources">{labels.api}</a>
          <a href="https://github.com/moatazsmohamed/fullstack-starter">{labels.source}</a>
          <Link href="/admin" prefetch={false}>
            {labels.admin}
          </Link>
        </div>
        <p className={styles.note}>{labels.adminNote}</p>
      </footer>
    </main>
  );
}
