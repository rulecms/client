import { describe, expect, it } from 'vitest';
import {
  buildRequestUrl,
  DEFAULT_DEV_BASE_URL,
  DEFAULT_PUBLISHED_BASE_URL,
} from './build-request-url';

describe('buildRequestUrl', () => {
  it('routes non-dev tokens to widget-cache with publishedKey query param', () => {
    const built = buildRequestUrl({
      token: 'prod.abc+123',
      publishedKey: 'env-1---feature/flags',
    });

    expect(built.normalizedBaseUrl).toBe(DEFAULT_PUBLISHED_BASE_URL);
    const parsed = new URL(built.url);
    expect(parsed.origin).toBe('https://widget-cache.rulecms.com');
    expect(parsed.pathname).toBe('/api/v1/c/remote-configuration/get');
    expect(parsed.searchParams.get('token')).toBe('prod.abc+123');
    expect(parsed.searchParams.get('publishedKey')).toBe('env-1---feature/flags');
    expect(parsed.searchParams.has('configurationKey')).toBe(false);
  });

  it('routes dev. tokens to rulecms.com dev endpoint with configurationKey query param', () => {
    const built = buildRequestUrl({
      token: 'dev.secret_token',
      publishedKey: 'feature-flags',
    });

    expect(built.normalizedBaseUrl).toBe(DEFAULT_DEV_BASE_URL);
    const parsed = new URL(built.url);
    expect(parsed.origin).toBe('https://rulecms.com');
    expect(parsed.pathname).toBe('/api/v1/c/dev/remote-configuration/get');
    expect(parsed.searchParams.get('token')).toBe('dev.secret_token');
    expect(parsed.searchParams.get('configurationKey')).toBe('feature-flags');
    expect(parsed.searchParams.has('publishedKey')).toBe(false);
  });

  it('supports custom http and https baseUrl with optional path and strips trailing slashes', () => {
    const built = buildRequestUrl({
      token: 'tok_live',
      publishedKey: 'env1---cfg',
      baseUrl: 'http://localhost:3000/proxy///',
    });

    expect(built.normalizedBaseUrl).toBe('http://localhost:3000/proxy');
    expect(built.url).toBe(
      'http://localhost:3000/proxy/api/v1/c/remote-configuration/get?token=tok_live&publishedKey=env1---cfg',
    );
  });

  it('uses custom baseUrl with dev endpoint for dev. tokens', () => {
    const built = buildRequestUrl({
      token: 'dev.local',
      publishedKey: 'my-key',
      baseUrl: 'https://staging.example.com/',
    });

    expect(built.normalizedBaseUrl).toBe('https://staging.example.com');
    expect(built.url).toBe(
      'https://staging.example.com/api/v1/c/dev/remote-configuration/get?token=dev.local&configurationKey=my-key',
    );
  });

  it('rejects malformed or non-http(s) baseUrl', () => {
    for (const badBaseUrl of ['', '   ', 'not-a-url', 'ftp://example.com', 'file:///tmp']) {
      expect(() =>
        buildRequestUrl({
          token: 'tok_123',
          publishedKey: 'env1---cfg',
          baseUrl: badBaseUrl,
        }),
      ).toThrow(TypeError);
      expect(() =>
        buildRequestUrl({
          token: 'tok_123',
          publishedKey: 'env1---cfg',
          baseUrl: badBaseUrl,
        }),
      ).toThrow(/"baseUrl"/);
    }
  });
});
