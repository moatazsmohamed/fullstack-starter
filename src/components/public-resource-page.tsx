import Link from 'next/link';
import {
  discoverResources,
  ResourceStoreUnavailableError,
  type DiscoveryResult,
} from '@/lib/resources';
import {
  copy,
  discoveryCopy,
  formatResourceCount,
  localizeResource,
  localeInfo,
  type Locale,
} from '@/lib/localization';
import {
  DISCOVERY_QUERY_MAX,
  discoveryHref,
  parseDiscoveryParams,
  type SearchParams,
} from '@/lib/discovery';
import { detailCopy, resourceDetailHref } from '@/lib/resource-detail';
import styles from './public-resource-page.module.css';
import { categoryCopy, resourceCategories } from '@/lib/resource-category';

const stack = ['Next.js', 'TypeScript', 'PostgreSQL', 'MIT'];

export async function PublicResourcePage({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<SearchParams>;
}) {
  const labels = copy[locale];
  const searchLabels = discoveryCopy[locale];
  const categoryLabels = categoryCopy[locale];
  const params = parseDiscoveryParams(await searchParams);
  let result: DiscoveryResult = { resources: [], total: 0, page: 1, pageCount: 1, capped: false };
  let unavailable = false;

  try {
    result = await discoverResources(params, locale);
  } catch (error) {
    if (error instanceof ResourceStoreUnavailableError) {
      unavailable = true;
    } else {
      throw error;
    }
  }

  const { resources, total, page, pageCount, capped } = result;
  const localeParams = { ...params, page };
  const filtered = Boolean(params.q || params.category);
  const formatCount = (n: number) => formatResourceCount(n, locale);

  return (
    <main className={styles.page}>
      <a className={styles.skipLink} href="#resource-query">
        {detailCopy[locale].skip}
      </a>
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
            href={discoveryHref('ar', localeParams)}
            lang="ar"
            hrefLang="ar"
            aria-current={locale === 'ar' ? 'page' : undefined}
          >
            العربية
          </Link>
          <Link
            href={discoveryHref('en', localeParams)}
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
            <span>{filtered ? searchLabels.matched : searchLabels.total}</span>
            <strong>{unavailable ? labels.unavailableCount : formatCount(total)}</strong>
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
        <form
          className={styles.searchForm}
          action={localeInfo[locale].home}
          method="get"
          role="search"
        >
          <label htmlFor="resource-query">{searchLabels.label}</label>
          <p id="search-hint">{searchLabels.hint}</p>
          <div className={styles.searchControls}>
            <input
              id="resource-query"
              type="search"
              name="q"
              defaultValue={params.q}
              maxLength={DISCOVERY_QUERY_MAX}
              placeholder={searchLabels.placeholder}
              aria-describedby="search-hint"
              dir="auto"
            />
            <div className={styles.categoryControl}>
              <label htmlFor="resource-category">{categoryLabels.label}</label>
              <select id="resource-category" name="category" defaultValue={params.category ?? ''}>
                <option value="">{categoryLabels.all}</option>
                {resourceCategories.map((category) => (
                  <option key={category} value={category}>
                    {categoryLabels.categories[category]}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit">{searchLabels.submit}</button>
            {filtered && <Link href={localeInfo[locale].home}>{searchLabels.clear}</Link>}
          </div>
        </form>
        {!unavailable && (
          <p className={styles.resultsLabel} role="status">
            {filtered ? searchLabels.matched : searchLabels.total}: {formatCount(total)}
          </p>
        )}
        {unavailable || resources.length === 0 ? (
          <p className={styles.empty} role="status">
            {unavailable ? labels.unavailable : filtered ? searchLabels.noMatches : labels.empty}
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
                  <span
                    className={styles.categoryBadge}
                    lang={locale}
                    dir={localeInfo[locale].dir}
                    data-category={entry.category}
                  >
                    {categoryLabels.categories[entry.category]}
                  </span>
                  <h3>
                    <Link
                      className={styles.resourceLink}
                      href={resourceDetailHref(locale, resource.slug)}
                    >
                      <bdi>{resource.title}</bdi>
                    </Link>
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
        {!unavailable && pageCount > 1 && (
          <nav className={styles.pagination} aria-label={searchLabels.pagination}>
            {page > 1 && (
              <Link rel="prev" href={discoveryHref(locale, { ...params, page: page - 1 })}>
                {searchLabels.previous}
              </Link>
            )}
            <span aria-current="page">
              {searchLabels.page} {formatCount(page)} {searchLabels.of} {formatCount(pageCount)}
            </span>
            {page < pageCount && (
              <Link rel="next" href={discoveryHref(locale, { ...params, page: page + 1 })}>
                {searchLabels.next}
              </Link>
            )}
          </nav>
        )}
        {!unavailable && capped && <p className={styles.resultsLabel}>{searchLabels.narrow}</p>}
      </section>

      <footer className={styles.footer}>
        <h2>{labels.developerHeading}</h2>
        <p>{labels.developerIntro}</p>
        <div className={styles.links}>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Raw JSON endpoint, not a client-routed page. */}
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
