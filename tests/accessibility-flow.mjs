import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const locales = [
  {
    locale: 'ar',
    dir: 'rtl',
    home: '/',
    detail: '/resources/quick-start-guide',
    title: 'دليل البدء السريع',
    skip: 'انتقل إلى البحث في الموارد',
    search: 'ابحث في الموارد',
    category: 'التصنيف',
    filterLabel: 'الأدلة',
    clear: 'مسح البحث',
    breadcrumb: 'مسار التنقّل',
    back: 'العودة إلى مكتبة الموارد',
    share: 'مشاركة المورد',
    copy: 'نسخ الرابط',
    direct: 'الرابط المباشر',
  },
  {
    locale: 'en',
    dir: 'ltr',
    home: '/en',
    detail: '/en/resources/quick-start-guide',
    title: 'Quick-start guide',
    skip: 'Skip to resource search',
    search: 'Search resources',
    category: 'Category',
    filterLabel: 'Guides',
    clear: 'Clear search',
    breadcrumb: 'Breadcrumb',
    back: 'Back to resource library',
    share: 'Share this resource',
    copy: 'Copy link',
    direct: 'Direct link',
  },
];

function assertLoopback(url) {
  const parsed = new URL(url);
  assert.equal(parsed.protocol, 'http:');
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname),
    'The accessibility test only accepts a local smoke server.',
  );
  assert.ok(!parsed.username && !parsed.password);
}

async function checkReflow(page, label) {
  const geometry = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(
    geometry.content <= geometry.viewport + 1,
    `${label}: horizontal overflow ${JSON.stringify(geometry)}`,
  );
}

async function checkRules(page, path) {
  // WCAG A/AA rules; a zero count is not a full accessibility compliance claim.
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const violations = results.violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  }));
  console.log(
    `[a11y] ${path}: ${results.passes.length} rules passed, ${results.incomplete.length} need manual review, ${violations.length} violations.`,
  );
  assert.deepEqual(violations, [], `Accessibility rule violations on ${path}`);
}

function assertReadingOrder(snapshot, ordered) {
  let last = -1;
  for (const text of ordered) {
    const next = snapshot.indexOf(text, last + 1);
    assert.ok(next > last, `Expected reading-order item: ${text}\n${snapshot}`);
    last = next;
  }
}

async function focusOutline(page) {
  return page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { width: Number.parseFloat(style.outlineWidth), style: style.outlineStyle };
  });
}

// Check computed styles, not just documentation or declared token values.
async function checkTokenContrast(page, selector, kind = 'text') {
  const result = await page
    .locator(selector)
    .first()
    .evaluate((element, kind) => {
      const style = getComputedStyle(element);
      const rgb = (color) => {
        const parts = color.match(/[\d.]+/g)?.map(Number);
        if (!parts || parts.length !== 3) throw new Error('Expected opaque RGB color.');
        return parts;
      };
      let background = style.backgroundColor;
      let parent = element.parentElement;
      while ((background === 'rgba(0, 0, 0, 0)' || background === 'transparent') && parent) {
        background = getComputedStyle(parent).backgroundColor;
        parent = parent.parentElement;
      }
      const foreground =
        kind === 'border'
          ? style.borderTopColor
          : kind === 'focus'
            ? style.outlineColor
            : style.color;
      const luma = (color) =>
        rgb(color)
          .map((channel) => {
            const s = channel / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          })
          .reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
      const l = [luma(foreground), luma(background)].sort((a, b) => b - a);
      return (l[0] + 0.05) / (l[1] + 0.05);
    }, kind);
  assert.ok(
    result >= (kind === 'text' ? 4.5 : 3),
    selector + ' computed contrast ' + result.toFixed(2),
  );
  return result;
}

export async function runAccessibilityFlow(baseUrl) {
  assertLoopback(baseUrl);
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
  });
  try {
    for (const labels of locales) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      // Do not permit any external request while testing the app.
      await context.route('**/*', (route) => {
        const target = new URL(route.request().url());
        return target.origin === baseUrl ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      await page.goto(baseUrl + labels.home);
      await checkRules(page, labels.home);
      assert.equal(await page.locator('html').getAttribute('lang'), labels.locale);
      assert.equal(await page.locator('html').getAttribute('dir'), labels.dir);
      const palette = await Promise.all([
        checkTokenContrast(page, 'main h1'),
        checkTokenContrast(page, 'main article h3 a'),
        checkTokenContrast(page, 'main article p'),
        checkTokenContrast(page, 'main [aria-current="page"]'),
        checkTokenContrast(page, '#resource-query', 'border'),
        checkTokenContrast(page, '#resource-category', 'border'),
      ]);
      console.log(
        '[design tokens ' +
          labels.locale +
          '] actual catalog computed ratios: ' +
          palette.map((n) => n.toFixed(2)).join(', '),
      );
      const search = page.getByRole('searchbox', { name: labels.search, exact: true });
      assert.equal(await search.count(), 1);
      await page.keyboard.press('Tab');
      assert.equal(
        await page.evaluate(() => document.activeElement.textContent.trim()),
        labels.skip,
      );
      const outline = await focusOutline(page);
      assert.ok(outline.width >= 2 && outline.style !== 'none', 'Skip link lacks visible outline');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.id === 'resource-query');
      const searchOutline = await focusOutline(page);
      await checkTokenContrast(page, '#resource-query', 'focus');
      assert.ok(
        searchOutline.width >= 2 && searchOutline.style !== 'none',
        'Search input lacks visible focus',
      );
      const catalogSnapshot = await page.locator('main').ariaSnapshot();
      assertReadingOrder(catalogSnapshot, [labels.skip, labels.search, labels.title]);

      const category = page.getByRole('combobox', { name: labels.category, exact: true });
      assert.equal(await category.count(), 1);
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'resource-category');
      const categoryOutline = await focusOutline(page);
      assert.ok(categoryOutline.width >= 2 && categoryOutline.style !== 'none');
      await page.keyboard.press('ArrowDown'); // general
      await page.keyboard.press('ArrowDown'); // guides
      assert.equal(await category.inputValue(), 'guides');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.waitForURL((url) => url.searchParams.get('category') === 'guides');
      assert.equal(await page.locator('article').count(), 1);
      assert.equal(
        await page.locator('[data-category="guides"]').textContent(),
        labels.filterLabel,
      );
      assert.equal(await category.inputValue(), 'guides');
      await checkRules(page, labels.home + '?category=guides');
      await page.goto(baseUrl + labels.home);
      // 320 CSS px is also the reflow viewport equivalent of a 1280px desktop at 400%.
      await page.setViewportSize({ width: 320, height: 800 });
      await checkReflow(page, labels.home + ' at 320 CSS px');
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.getByRole('link', { name: labels.title, exact: true }).click();
      await page.waitForURL(baseUrl + labels.detail);
      const crumb = page.getByRole('navigation', { name: labels.breadcrumb });
      assert.equal(await crumb.locator('[aria-current="page"]').count(), 1);
      assert.equal(
        await crumb.getByRole('link', { name: labels.back }).getAttribute('href'),
        labels.home,
      );
      await checkRules(page, labels.detail);
      await checkTokenContrast(page, 'main h1');
      await checkTokenContrast(page, 'main article p');
      const detailSnapshot = await page.locator('main').ariaSnapshot();
      assertReadingOrder(detailSnapshot, [
        labels.breadcrumb,
        labels.back,
        labels.title,
        labels.share,
        labels.copy,
        labels.direct,
      ]);
      console.log(`[reading-order ${labels.locale}]\n${detailSnapshot}`);
      await page.setViewportSize({ width: 320, height: 800 });
      await checkReflow(page, labels.detail + ' at 320 CSS px');

      await page.emulateMedia({ reducedMotion: 'reduce' });
      const motion = await page.evaluate(() => {
        const button = document.querySelector('button');
        // Add a synthetic motion probe to confirm the user preference overrides future motion.
        button.style.transition = 'transform 2s';
        button.style.animation = 'probe 2s';
        button.style.scrollBehavior = 'smooth';
        const style = getComputedStyle(button);
        return {
          transition: style.transitionDuration,
          animation: style.animationName,
          scroll: style.scrollBehavior,
        };
      });
      assert.equal(motion.transition, '0s');
      assert.equal(motion.animation, 'none');
      assert.equal(motion.scroll, 'auto');
      await crumb.getByRole('link', { name: labels.back }).click();
      await page.waitForURL(baseUrl + labels.home);
      await context.close();
    }
    console.log('Accessibility checks passed for both locale catalogs and detail pages.');
  } finally {
    await browser.close();
  }
}
