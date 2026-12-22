import { expect, it } from 'vitest';

interface KnownBug<T> {
  /** Runs the code and returns what it does. */
  observe: () => T | Promise<T>;
  /** What it does today. */
  today: T;
  /** What it should do. */
  correct: T;
}

const matches = (seen: unknown, wanted: unknown) => {
  try {
    expect(seen).toEqual(wanted);
    return true;
  } catch {
    return false;
  }
};

/**
 * Documents a confirmed bug with both its current and its correct result.
 *
 * Passes while the bug behaves as documented. Once fixed it fails and asks to
 * be turned into a normal test. "npm run test:bugs" makes every open bug fail.
 */
export function knownBug<T>(id: string, title: string, bug: KnownBug<T>) {
  it(`[${id}] ${title}`, async () => {
    const seen = await bug.observe();

    if (import.meta.env['STRICT_BUGS']) {
      expect(seen).toEqual(bug.correct);
      return;
    }
    if (matches(seen, bug.correct)) {
      throw new Error(
        `${id} is fixed. Replace knownBug() with a normal test that expects the correct result.`
      );
    }
    expect(seen).toEqual(bug.today);
  });
}
