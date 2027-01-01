import { describe, expect, it } from 'vitest';
import { resetPort } from '../../scripts/dev-reset.mjs';
import {
  disposableTarget,
  nodeSupported,
  npmSupported,
  postgresSupported,
} from '../../scripts/toolchain-check.mjs';

describe('development replacement opt-in', () => {
  it('requires explicit fresh replacement and a valid nonprivileged port', () => {
    expect(resetPort(['--fresh-disposable', '--port', '55433'], 'development')).toBe(55433);
    for (const args of [
      [],
      ['--port', '55433'],
      ['--fresh-disposable', '--port', '65536'],
      ['--fresh-disposable', '--port', '22'],
      ['--fresh-disposable', '--port', '55433', '--extra'],
      ['--fresh-disposable', '--port', '55433;rm'],
    ])
      expect(() => resetPort(args, 'development')).toThrow();
    expect(() => resetPort(['--fresh-disposable', '--port', '55433'], 'production')).toThrow();
  });
});

describe('supported toolchain diagnostics', () => {
  it('bounds supported Node/npm/PostgreSQL versions', () => {
    expect(nodeSupported('v22.13.0')).toBe(true);
    expect(nodeSupported('v22.12.0')).toBe(false);
    expect(nodeSupported('v22.11.9')).toBe(false);
    expect(nodeSupported('v24.0.0')).toBe(false);
    expect(nodeSupported('v22.13.0-rc')).toBe(false);
    expect(npmSupported('10.9.0')).toBe(true);
    expect(npmSupported('11.1.0')).toBe(true);
    expect(npmSupported('12.0.0')).toBe(false);
    expect(npmSupported('10.9.0 extra')).toBe(false);
    expect(postgresSupported('170004')).toBe(true);
    expect(postgresSupported('180001')).toBe(false);
    expect(postgresSupported('17.4')).toBe(false);
  });
  it('refuses all but an explicit local disposable target', () => {
    const fixture = 'postgresql://fixture:synthetic@127.0.0.1:55432/starter_audit_disposable_ci';
    expect(disposableTarget(fixture, 'test')?.pathname).toBe('/starter_audit_disposable_ci');
    for (const target of [
      '',
      fixture.replace('127.0.0.1', 'db.example.test'),
      fixture.replace('127.0.0.1', 'localhost'),
      fixture.replace(':55432', ''),
      fixture.replace('starter_audit_disposable_ci', 'app'),
      fixture + '?schema=public',
      fixture + '#fragment',
    ])
      expect(disposableTarget(target, 'test')).toBeNull();
    expect(disposableTarget(fixture, 'production')).toBeNull();
  });
});
