import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = 'https://github.com/moatazsmohamed/fullstack-starter';

function contents(path) {
  return readFileSync(resolve(root, path), 'utf8');
}

export function verifyDocumentationReferences() {
  const scripts = JSON.parse(contents('package.json')).scripts;
  const paths = [
    'README.md',
    'CONTRIBUTING.md',
    'docs/public-claims.md',
    'docs/troubleshooting.md',
  ];
  let links = 0;
  let commands = 0;
  for (const path of paths) {
    const markdown = contents(path);
    // This project's entry-point docs use simple inline Markdown links.
    for (const match of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
      const href = match[1];
      if (href.startsWith('https://')) {
        assert.ok([source, source + '/actions'].includes(href), 'Unexpected external doc link');
      } else if (!href.startsWith('#')) {
        const target = resolve(root, dirname(path), href.split('#')[0]);
        const rel = relative(root, target);
        assert.ok(rel && !rel.startsWith('..') && existsSync(target), 'Missing local doc link');
        assert.ok(statSync(target).isFile(), 'Doc reference is not a file');
      }
      links++;
    }
    for (const match of markdown.matchAll(/\bnpm run ([\w:-]+)/g)) {
      assert.ok(Object.hasOwn(scripts, match[1]), 'Unknown npm run command: ' + match[1]);
      commands++;
    }
  }
  const readme = contents('README.md');
  assert.deepEqual(
    [...readme.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]),
    ['docs/project-profile.svg'],
  );
  assert.equal([...readme.matchAll(/!\[[^\]]*\]\(/g)].length, 0);
  assert.match(contents('docs/project-profile.svg'), /not a product screenshot/);
  assert.match(readme, /not an application screenshot/);
  assert.ok(links > 20 && commands > 20);
  console.log(
    '[docs-evidence] Local documentation references, npm script names and decorative banner checked: ' +
      links +
      ' links, ' +
      commands +
      ' command references.',
  );
}

// Inspect actual rendered anchors, not the escaped HTML in hydration payloads.
function anchors(html) {
  return new Set(
    [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&')),
  );
}

export async function verifyPublicClaims(get, payload) {
  const locales = [
    {
      home: '/',
      prefix: '/resources/',
      other: '/en/resources/',
      lang: 'ar',
      dir: 'rtl',
      icon: '/icon-ar.svg',
    },
    {
      home: '/en',
      prefix: '/en/resources/',
      other: '/resources/',
      lang: 'en',
      dir: 'ltr',
      icon: '/icon-en.svg',
    },
  ];
  for (const row of payload.resources) {
    assert.deepEqual(Object.keys(row).sort(), ['description', 'slug', 'title']);
    assert.match(row.title, /[\u0600-\u06ff]/u);
    const detail = await (await get('/api/resources/' + row.slug)).json();
    assert.deepEqual(detail, { resource: row });
  }
  for (const locale of locales) {
    const html = await (await get(locale.home)).text();
    assert.match(
      html,
      new RegExp('<html[^>]*lang="' + locale.lang + '"[^>]*dir="' + locale.dir + '"'),
    );
    assert.ok(html.includes('href="' + locale.icon + '"'));
    const icon = await get(locale.icon);
    assert.match(icon.headers.get('content-type'), /image\/svg\+xml/);
    const links = anchors(html);
    for (const path of ['/', '/en', '/api/resources', '/admin', source]) {
      assert.ok(links.has(path), 'Catalog missing documented link: ' + path);
    }
    for (const { slug, title } of payload.resources) {
      const path = locale.prefix + slug;
      assert.ok(links.has(path));
      const detail = await (await get(path)).text();
      const detailLinks = anchors(detail);
      assert.ok(detailLinks.has(locale.home));
      assert.ok(detailLinks.has(locale.other + slug));
      assert.ok(detailLinks.has(path));
      if (locale.lang === 'ar') assert.ok(detail.includes(title));
    }
  }
  // Search/filter and clamped page survive navigation via an actual rendered link.
  const filtered = await (await get('/?q=quick&category=guides&page=999')).text();
  const englishPath = '/en?q=quick&category=guides';
  assert.ok(anchors(filtered).has(englishPath));
  const english = await (await get(englishPath)).text();
  assert.match(english, /<html[^>]*lang="en"[^>]*dir="ltr"/);
  assert.ok(english.includes('Quick-start guide'));
  assert.ok(!anchors(english).has('/en/resources/safe-api-basics'));
  assert.ok(anchors(english).has('/?q=quick&category=guides'));
  console.log(
    '[docs-evidence] Real source JSON/detail fields, 2 catalogs, 6 detail link sets, 2 SVG icons, repository URL and filtered locale links verified. External links not opened.',
  );
}
