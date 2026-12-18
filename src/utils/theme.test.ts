import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkBrowserStorageHealth,
  parseThemeMode,
  toggleThemeMode,
} from './theme';

test('parseThemeMode defaults safely to day and accepts night', () => {
  assert.equal(parseThemeMode('night'), 'night');
  assert.equal(parseThemeMode('day'), 'day');
  assert.equal(parseThemeMode(null), 'day');
  assert.equal(parseThemeMode('invalid'), 'day');
});

test('toggleThemeMode switches between day and night', () => {
  assert.equal(toggleThemeMode('day'), 'night');
  assert.equal(toggleThemeMode('night'), 'day');
});

test('checkBrowserStorageHealth reports healthy, near-capacity, and write-error states', async () => {
  const mem = new Map<string, string>();
  const healthyStorage = {
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    getItem: (k: string) => mem.get(k) ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };

  const healthy = await checkBrowserStorageHealth(healthyStorage, async () => ({
    usage: 10 * 1024 * 1024,
    quota: 100 * 1024 * 1024,
  }));
  assert.equal(healthy.available, true);
  assert.equal(healthy.nearCapacity, false);
  assert.equal(healthy.error, null);

  const nearFull = await checkBrowserStorageHealth(healthyStorage, async () => ({
    usage: 90 * 1024 * 1024,
    quota: 100 * 1024 * 1024,
  }));
  assert.equal(nearFull.available, true);
  assert.equal(nearFull.nearCapacity, true);

  const failingStorage = {
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    getItem: () => null,
    removeItem: () => undefined,
  };
  const failed = await checkBrowserStorageHealth(failingStorage);
  assert.equal(failed.available, false);
  assert.equal(failed.nearCapacity, true);
  assert.ok(failed.error && failed.error.includes('QuotaExceededError'));
});
