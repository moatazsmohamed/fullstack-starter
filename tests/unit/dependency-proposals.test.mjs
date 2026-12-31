import { describe, expect, it } from 'vitest';
import {
  directDependencies,
  proposeVersion,
  proposalMarkdown,
} from '../../scripts/dependency-proposals.mjs';

const manifest = { dependencies: { react: '^19' }, devDependencies: { vitest: '5.1.2' } };
const lock = {
  lockfileVersion: 3,
  packages: {
    '': manifest,
    'node_modules/react': { version: '19.3.1' },
    'node_modules/vitest': { version: '5.1.2' },
  },
};

describe('read-only dependency proposals', () => {
  it('pairs the direct manifest with exact lockfile versions, not transitive or resolved URLs', () => {
    const entries = directDependencies(manifest, lock);
    expect(entries).toEqual([
      { name: 'react', group: 'dependencies', range: '^19', current: '19.3.1' },
      { name: 'vitest', group: 'devDependencies', range: '5.1.2', current: '5.1.2' },
    ]);
    const text = proposalMarkdown([
      proposeVersion(entries[0], '20.0.0'),
      proposeVersion(entries[1], '5.1.3'),
    ]);
    expect(text).toContain('| react | dependencies | ^19 | 19.3.1 | 20.0.0 | major review |');
    expect(text).toContain('| vitest | devDependencies | 5.1.2 | 5.1.2 | 5.1.3 | patch review |');
    expect(text).toContain('separate maintainer approval');
  });
  it('distinguishes current, minor and registry older without recommending downgrades', () => {
    const [entry] = directDependencies(manifest, lock);
    expect(proposeVersion(entry, '19.3.1').change).toBe('current');
    expect(proposeVersion(entry, '19.4.0').change).toBe('minor review');
    expect(proposeVersion(entry, '19.2.0').change).toContain('registry older');
  });
  it('fails closed on unsupported specs, inconsistent lock and unsafe versions', () => {
    expect(() =>
      directDependencies({ dependencies: { href: 'https://example.invalid' } }, lock),
    ).toThrow();
    expect(() =>
      directDependencies({ ...manifest, dependencies: { react: '^20' } }, lock),
    ).toThrow();
    const [entry] = directDependencies(manifest, lock);
    for (const version of ['19.3.2\nprivate-fixture', '19.3.2-beta.1', null, ['20.0.0']])
      expect(() => proposeVersion(entry, version)).toThrow();
    expect(() =>
      proposalMarkdown([{ ...entry, latest: '20.0.0', name: '| private-fixture' }]),
    ).toThrow();
  });
});
