import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRemoteConfiguration } from './get-remote-configuration';
import { RemoteConfigurationError } from './remote-configuration-error';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeOkResponse(overrides: Record<string, unknown> = {}): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data: {
        publishedKey: 'env1---app-flags',
        key: 'app-flags',
        name: 'App Flags',
        version: '1.2.0',
        environmentName: 'Production',
        configuration: { featureA: true },
        lastPublishedAt: '2026-12-25T12:00:00.000Z',
        ...overrides,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('getRemoteConfiguration', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fetches published configuration for non-dev tokens without using window or console', async () => {
    expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const fetchMock = vi.fn().mockResolvedValue(makeOkResponse());
    vi.stubGlobal('fetch', fetchMock);

    interface Flags {
      featureA: boolean;
    }

    const result = await getRemoteConfiguration<Flags>({
      token: 'live_token_123',
      publishedKey: 'env1---app-flags',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://widget-cache.rulecms.com/api/v1/c/remote-configuration/get?token=live_token_123&publishedKey=env1---app-flags',
    );
    expect(result).toEqual({
      publishedKey: 'env1---app-flags',
      key: 'app-flags',
      name: 'App Flags',
      version: '1.2.0',
      environmentName: 'Production',
      configuration: { featureA: true },
      lastPublishedAt: '2026-12-25T12:00:00.000Z',
    });
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('routes dev. tokens to the rulecms.com dev endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      makeOkResponse({
        publishedKey: 'app-flags',
        environmentName: 'Development',
        lastPublishedAt: '',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await getRemoteConfiguration({
      token: 'dev.token_abc',
      publishedKey: 'app-flags',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://rulecms.com/api/v1/c/dev/remote-configuration/get?token=dev.token_abc&configurationKey=app-flags',
    );
    expect(result.publishedKey).toBe('app-flags');
    expect(result.lastPublishedAt).toBe('');
  });

  it('rejects immediately with ABORTED if caller signal is already aborted', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    controller.abort();

    await expect(
      getRemoteConfiguration({
        token: 'tok_pre_aborted',
        publishedKey: 'env1---flags',
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({
      name: 'RemoteConfigurationError',
      status: null,
      code: 'ABORTED',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aborts the underlying fetch when the only caller aborts', async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const callerController = new AbortController();
    const promise = getRemoteConfiguration({
      token: 'tok_abort_single',
      publishedKey: 'env1---flags',
      signal: callerController.signal,
    });

    expect(capturedSignal?.aborted).toBe(false);
    callerController.abort();

    await expect(promise).rejects.toMatchObject({
      name: 'RemoteConfigurationError',
      status: null,
      code: 'ABORTED',
    });
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('times out and aborts the underlying fetch when timeoutMs expires', async () => {
    vi.useFakeTimers();

    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const promise = getRemoteConfiguration({
      token: 'tok_timeout_single',
      publishedKey: 'env1---flags',
      timeoutMs: 250,
    });
    const assertion = expect(promise).rejects.toMatchObject({
      name: 'RemoteConfigurationError',
      status: null,
      code: 'TIMEOUT',
    });

    await vi.advanceTimersByTimeAsync(250);
    await assertion;
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('shares one underlying request for simultaneous identical calls and does not cache after settlement', async () => {
    const firstDeferred = createDeferred<Response>();
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(firstDeferred.promise)
      .mockResolvedValueOnce(makeOkResponse({ version: '1.3.0' }));
    vi.stubGlobal('fetch', fetchMock);

    const p1 = getRemoteConfiguration({
      token: 'tok_shared',
      publishedKey: 'env1---flags',
    });
    const p2 = getRemoteConfiguration({
      token: 'tok_shared',
      publishedKey: 'env1---flags',
      baseUrl: 'https://widget-cache.rulecms.com/',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    firstDeferred.resolve(makeOkResponse({ version: '1.2.0' }));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.version).toBe('1.2.0');
    expect(r2.version).toBe('1.2.0');

    // After settlement, nothing is cached: next call makes a fresh request
    const r3 = await getRemoteConfiguration({
      token: 'tok_shared',
      publishedKey: 'env1---flags',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(r3.version).toBe('1.3.0');
  });

  it('does not deduplicate calls with different baseUrl, token, or key', async () => {
    const d1 = createDeferred<Response>();
    const d2 = createDeferred<Response>();
    const d3 = createDeferred<Response>();
    const d4 = createDeferred<Response>();

    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(d1.promise)
      .mockReturnValueOnce(d2.promise)
      .mockReturnValueOnce(d3.promise)
      .mockReturnValueOnce(d4.promise);
    vi.stubGlobal('fetch', fetchMock);

    const p1 = getRemoteConfiguration({
      token: 'tok_a',
      publishedKey: 'env1---k1',
    });
    const p2 = getRemoteConfiguration({
      token: 'tok_b',
      publishedKey: 'env1---k1',
    });
    const p3 = getRemoteConfiguration({
      token: 'tok_a',
      publishedKey: 'env1---k2',
    });
    const p4 = getRemoteConfiguration({
      token: 'tok_a',
      publishedKey: 'env1---k1',
      baseUrl: 'https://other.example.com',
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);

    d1.resolve(makeOkResponse({ version: '1.0.0' }));
    d2.resolve(makeOkResponse({ version: '2.0.0' }));
    d3.resolve(makeOkResponse({ version: '3.0.0' }));
    d4.resolve(makeOkResponse({ version: '4.0.0' }));

    const results = await Promise.all([p1, p2, p3, p4]);
    expect(results.map((r) => r.version)).toEqual([
      '1.0.0',
      '2.0.0',
      '3.0.0',
      '4.0.0',
    ]);
  });

  it('rejects all shared callers when the shared request fails', async () => {
    const deferred = createDeferred<Response>();
    const fetchMock = vi.fn().mockReturnValue(deferred.promise);
    vi.stubGlobal('fetch', fetchMock);

    const p1 = getRemoteConfiguration({
      token: 'tok_fail',
      publishedKey: 'env1---flags',
    });
    const p2 = getRemoteConfiguration({
      token: 'tok_fail',
      publishedKey: 'env1---flags',
    });

    deferred.resolve(
      new Response(
        JSON.stringify({
          success: false,
          error: 'Not found',
          code: 'CONFIGURATION_NOT_FOUND',
        }),
        { status: 404 },
      ),
    );

    await expect(p1).rejects.toMatchObject({
      status: 404,
      code: 'CONFIGURATION_NOT_FOUND',
    });
    await expect(p2).rejects.toMatchObject({
      status: 404,
      code: 'CONFIGURATION_NOT_FOUND',
    });
  });

  it('keeps the underlying request alive when one shared caller aborts and cancels only when all leave', async () => {
    const deferred = createDeferred<Response>();
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return deferred.promise;
    });
    vi.stubGlobal('fetch', fetchMock);

    const c1 = new AbortController();
    const c2 = new AbortController();

    const p1 = getRemoteConfiguration({
      token: 'tok_multi_abort',
      publishedKey: 'env1---flags',
      signal: c1.signal,
    });
    const p2 = getRemoteConfiguration({
      token: 'tok_multi_abort',
      publishedKey: 'env1---flags',
      signal: c2.signal,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Caller 1 aborts; underlying request must stay alive for caller 2
    c1.abort();
    await expect(p1).rejects.toMatchObject({
      status: null,
      code: 'ABORTED',
    });
    expect(capturedSignal?.aborted).toBe(false);

    // Resolve underlying request; caller 2 succeeds
    deferred.resolve(makeOkResponse({ version: '2.0.0' }));
    const r2 = await p2;
    expect(r2.version).toBe('2.0.0');
  });

  it('aborts the underlying request only after the last shared caller leaves', async () => {
    vi.useFakeTimers();

    const deferred = createDeferred<Response>();
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return deferred.promise;
    });
    vi.stubGlobal('fetch', fetchMock);

    const c1 = new AbortController();
    const p1 = getRemoteConfiguration({
      token: 'tok_all_leave',
      publishedKey: 'env1---flags',
      signal: c1.signal,
      timeoutMs: 5000,
    });
    const p2 = getRemoteConfiguration({
      token: 'tok_all_leave',
      publishedKey: 'env1---flags',
      timeoutMs: 200,
    });

    // First caller aborts: second is still waiting, so underlying request stays open
    c1.abort();
    await expect(p1).rejects.toMatchObject({ status: null, code: 'ABORTED' });
    expect(capturedSignal?.aborted).toBe(false);

    // Second caller times out: nobody is waiting now, so underlying request is aborted
    const p2Assertion = expect(p2).rejects.toMatchObject({
      status: null,
      code: 'TIMEOUT',
    });
    await vi.advanceTimersByTimeAsync(200);
    await p2Assertion;
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('keeps the underlying request alive when one shared caller times out', async () => {
    vi.useFakeTimers();

    const deferred = createDeferred<Response>();
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return deferred.promise;
    });
    vi.stubGlobal('fetch', fetchMock);

    const pFast = getRemoteConfiguration({
      token: 'tok_multi_timeout',
      publishedKey: 'env1---flags',
      timeoutMs: 100,
    });
    const pSlow = getRemoteConfiguration({
      token: 'tok_multi_timeout',
      publishedKey: 'env1---flags',
      timeoutMs: 5000,
    });

    const fastAssertion = expect(pFast).rejects.toMatchObject({
      status: null,
      code: 'TIMEOUT',
    });

    await vi.advanceTimersByTimeAsync(100);
    await fastAssertion;
    expect(capturedSignal?.aborted).toBe(false);

    deferred.resolve(makeOkResponse({ version: '3.0.0' }));
    const slowResult = await pSlow;
    expect(slowResult.version).toBe('3.0.0');
  });

  it('starts a fresh request after all waiters abort even if the abandoned fetch later settles', async () => {
    const abandonedDeferred = createDeferred<Response>();
    const freshDeferred = createDeferred<Response>();

    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(abandonedDeferred.promise)
      .mockReturnValueOnce(freshDeferred.promise);
    vi.stubGlobal('fetch', fetchMock);

    const c1 = new AbortController();
    const p1 = getRemoteConfiguration({
      token: 'tok_abandoned',
      publishedKey: 'env1---flags',
      signal: c1.signal,
    });
    c1.abort();
    await expect(p1).rejects.toMatchObject({ code: 'ABORTED', status: null });

    // Start a new request while abandonedDeferred is still pending
    const p2 = getRemoteConfiguration({
      token: 'tok_abandoned',
      publishedKey: 'env1---flags',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Abandoned fetch resolves late; must not overwrite or disturb p2
    abandonedDeferred.resolve(makeOkResponse({ version: 'stale' }));
    await Promise.resolve();

    // Joining while p2 is still in flight should still deduplicate with p2
    const p3 = getRemoteConfiguration({
      token: 'tok_abandoned',
      publishedKey: 'env1---flags',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    freshDeferred.resolve(makeOkResponse({ version: 'fresh' }));
    const [r2, r3] = await Promise.all([p2, p3]);
    expect(r2.version).toBe('fresh');
    expect(r3.version).toBe('fresh');
  });

  it('never leaks the token in any error message, property, or console call', async () => {
    const token = 'prod.secret_leak_check_789';
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(
          new Error(
            `Network failure fetching https://widget-cache.rulecms.com/api/v1/c/remote-configuration/get?token=${token}&publishedKey=k`,
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              success: false,
              error: `Token ${token} is not allowed`,
              code: 'TOKEN_INVALID',
            }),
            { status: 404 },
          ),
        ),
    );

    const errors: RemoteConfigurationError[] = [];
    for (let i = 0; i < 2; i += 1) {
      try {
        await getRemoteConfiguration({ token, publishedKey: 'env1---k' });
      } catch (err) {
        expect(err).toBeInstanceOf(RemoteConfigurationError);
        errors.push(err as RemoteConfigurationError);
      }
    }

    expect(errors).toHaveLength(2);
    for (const err of errors) {
      expect(err.message).not.toContain(token);
      expect(String(err.code)).not.toContain(token);
      expect(JSON.stringify(Object.getOwnPropertyNames(err).map((k) => (err as unknown as Record<string, unknown>)[k]))).not.toContain(token);
    }
    expect(errorSpy).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
  });
});
