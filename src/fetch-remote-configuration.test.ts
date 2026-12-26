import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRemoteConfiguration } from './fetch-remote-configuration';
import { RemoteConfigurationError } from './remote-configuration-error';

describe('fetchRemoteConfiguration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sends GET with Accept: application/json and the AbortSignal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            publishedKey: 'env1---cfg',
            key: 'cfg',
            name: 'Config',
            version: '1.0.0',
            environmentName: 'Production',
            configuration: { enabled: true },
            lastPublishedAt: '2026-12-25T00:00:00.000Z',
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    const url =
      'https://widget-cache.rulecms.com/api/v1/c/remote-configuration/get?token=tok_1&publishedKey=env1---cfg';

    const result = await fetchRemoteConfiguration(
      url,
      'tok_1',
      controller.signal,
    );

    expect(fetchMock).toHaveBeenCalledWith(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    expect(result.configuration).toEqual({ enabled: true });
  });

  it('wraps fetch rejections in NETWORK_ERROR without leaking the URL or token', async () => {
    const secretToken = 'prod.very_secret_token_999';
    const url = `https://widget-cache.rulecms.com/api/v1/c/remote-configuration/get?token=${secretToken}&publishedKey=env1---cfg`;

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValue(
          new TypeError(`fetch failed for ${url}: ECONNREFUSED`),
        ),
    );

    let caught: unknown;
    try {
      await fetchRemoteConfiguration(
        url,
        secretToken,
        new AbortController().signal,
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(RemoteConfigurationError);
    const err = caught as RemoteConfigurationError;
    expect(err.status).toBeNull();
    expect(err.code).toBe('NETWORK_ERROR');
    expect(err.message).not.toContain(secretToken);
    expect(JSON.stringify(err)).not.toContain(secretToken);
    expect('cause' in err).toBe(false);
  });
});
