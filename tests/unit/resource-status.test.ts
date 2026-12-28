import { describe, expect, it } from 'vitest';
import {
  canTransition,
  resourceTransitions,
  publicResourceWhere,
} from '../../src/lib/resource-status';

describe('resource states', () => {
  it('only returns published resources publicly', () =>
    expect(publicResourceWhere).toEqual({ status: 'published' }));
  it('allows publish only from draft', () => {
    expect(canTransition('draft', 'publish')).toBe(true);
    expect(canTransition('published', 'publish')).toBe(false);
    expect(canTransition('archived', 'publish')).toBe(false);
  });
  it('allows archive from draft and published, restores privately', () => {
    expect(canTransition('draft', 'archive')).toBe(true);
    expect(canTransition('published', 'archive')).toBe(true);
    expect(canTransition('archived', 'archive')).toBe(false);
    expect(canTransition('archived', 'restore')).toBe(true);
    expect(canTransition('draft', 'restore')).toBe(false);
    expect(resourceTransitions.restore.to).toBe('draft');
  });
});
