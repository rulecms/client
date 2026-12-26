import { describe, expect, it } from 'vitest';
import { DEFAULT_TIMEOUT_MS, validateOptions } from './validate-options';

describe('validateOptions', () => {
  it('accepts valid minimal options and applies default timeoutMs', () => {
    const result = validateOptions({
      token: 'tok_123',
      publishedKey: 'env1---flags',
    });

    expect(result).toEqual({
      token: 'tok_123',
      publishedKey: 'env1---flags',
      signal: undefined,
      timeoutMs: DEFAULT_TIMEOUT_MS,
      baseUrl: undefined,
    });
  });

  it('accepts valid full options', () => {
    const controller = new AbortController();
    const result = validateOptions({
      token: 'dev.tok_123',
      publishedKey: 'flags',
      signal: controller.signal,
      timeoutMs: 2500,
      baseUrl: 'https://example.com',
    });

    expect(result).toEqual({
      token: 'dev.tok_123',
      publishedKey: 'flags',
      signal: controller.signal,
      timeoutMs: 2500,
      baseUrl: 'https://example.com',
    });
  });

  it('rejects missing or non-object options', () => {
    for (const bad of [null, undefined, 'str', 42, []]) {
      expect(() =>
        validateOptions(bad as unknown as Parameters<typeof validateOptions>[0]),
      ).toThrow(TypeError);
      expect(() =>
        validateOptions(bad as unknown as Parameters<typeof validateOptions>[0]),
      ).toThrow(/options object/i);
    }
  });

  it('rejects missing, non-string, or blank token with a clear message', () => {
    for (const badToken of [undefined, null, '', '   ', 123]) {
      expect(() =>
        validateOptions({
          token: badToken as unknown as string,
          publishedKey: 'env1---flags',
        }),
      ).toThrow(TypeError);
      expect(() =>
        validateOptions({
          token: badToken as unknown as string,
          publishedKey: 'env1---flags',
        }),
      ).toThrow(/"token"/);
    }
  });

  it('rejects missing, non-string, or blank publishedKey with a clear message', () => {
    for (const badKey of [undefined, null, '', '   ', 123]) {
      expect(() =>
        validateOptions({
          token: 'tok_123',
          publishedKey: badKey as unknown as string,
        }),
      ).toThrow(TypeError);
      expect(() =>
        validateOptions({
          token: 'tok_123',
          publishedKey: badKey as unknown as string,
        }),
      ).toThrow(/"publishedKey"/);
    }
  });

  it('rejects non-positive, non-finite, or non-number timeoutMs', () => {
    for (const badTimeout of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, '1000']) {
      expect(() =>
        validateOptions({
          token: 'tok_123',
          publishedKey: 'env1---flags',
          timeoutMs: badTimeout as unknown as number,
        }),
      ).toThrow(/"timeoutMs"/);
    }
  });

  it('rejects invalid signal values', () => {
    for (const badSignal of [
      null,
      'abort',
      {},
      { aborted: false },
      { aborted: false, addEventListener: () => {} },
    ]) {
      expect(() =>
        validateOptions({
          token: 'tok_123',
          publishedKey: 'env1---flags',
          signal: badSignal as unknown as AbortSignal,
        }),
      ).toThrow(/"signal"/);
    }
  });

  it('rejects non-string baseUrl', () => {
    expect(() =>
      validateOptions({
        token: 'tok_123',
        publishedKey: 'env1---flags',
        baseUrl: 123 as unknown as string,
      }),
    ).toThrow(/"baseUrl"/);
  });
});
