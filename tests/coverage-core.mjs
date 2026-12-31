// Native Node coverage: exercise the exact source files, not Vite transforms.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasInputControl, isInputControl, truncateInput } from '../src/lib/input-text.ts';
import {
  categoryCopy,
  isResourceCategory,
  resourceCategories,
} from '../src/lib/resource-category.ts';
import {
  canTransition,
  publicResourceWhere,
  resourceTransitions,
} from '../src/lib/resource-status.ts';

test('reject controls without damaging multilingual text', () => {
  for (const control of ['\0', '\n', '\r', '\t', '\x7f', '\x9f', '\ud800', '\udfff']) {
    assert.equal(isInputControl(control), true);
    assert.equal(hasInputControl('عنوان' + control), true);
  }
  for (const allowed of ['\n', '\r', '\t']) {
    assert.equal(isInputControl(allowed, true), false);
    assert.equal(hasInputControl('line' + allowed + 'next', true), false);
  }
  assert.equal(isInputControl('\0', true), true);
  assert.equal(hasInputControl('العربية English 😀 日本語'), false);
  assert.equal(hasInputControl(''), false);
  assert.equal(truncateInput('a😀b', 2), 'a');
  assert.equal(truncateInput('a😀b', 3), 'a😀');
  assert.equal(truncateInput('عربي', 4), 'عربي');
  assert.equal(truncateInput('a', 0), '');
  assert.equal(truncateInput('', 0), '');
});

test('only declared categories enter the public filter', () => {
  for (const category of resourceCategories) {
    assert.equal(isResourceCategory(category), true);
    assert.ok(categoryCopy.ar.categories[category]);
    assert.ok(categoryCopy.en.categories[category]);
  }
  for (const invalid of [undefined, null, 42, ['guides'], 'GUIDES', '', 'guides ']) {
    assert.equal(isResourceCategory(invalid), false);
  }
});

test('publication state transitions preserve private resources', () => {
  assert.deepEqual(publicResourceWhere, { status: 'published' });
  const expected = {
    draft: [true, true, false],
    published: [false, true, false],
    archived: [false, false, true],
  };
  for (const [status, decisions] of Object.entries(expected)) {
    assert.deepEqual(
      ['publish', 'archive', 'restore'].map((action) => canTransition(status, action)),
      decisions,
    );
  }
  assert.equal(resourceTransitions.restore.to, 'draft');
});
