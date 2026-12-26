import type {
  GetRemoteConfigurationOptions,
  ValidatedRemoteConfigurationOptions,
} from './types';

export const DEFAULT_TIMEOUT_MS = 10_000;

export function validateOptions(
  options: GetRemoteConfigurationOptions,
): ValidatedRemoteConfigurationOptions {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new TypeError('getRemoteConfiguration requires an options object.');
  }

  if (typeof options.token !== 'string' || options.token.trim().length === 0) {
    throw new TypeError(
      'getRemoteConfiguration requires a non-empty "token" string.',
    );
  }

  if (
    typeof options.publishedKey !== 'string' ||
    options.publishedKey.trim().length === 0
  ) {
    throw new TypeError(
      'getRemoteConfiguration requires a non-empty "publishedKey" string.',
    );
  }

  const timeoutMs =
    options.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : options.timeoutMs;
  if (
    typeof timeoutMs !== 'number' ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  ) {
    throw new TypeError(
      'getRemoteConfiguration "timeoutMs" must be a positive finite number.',
    );
  }

  if (
    options.signal !== undefined &&
    (typeof options.signal !== 'object' ||
      options.signal === null ||
      typeof options.signal.aborted !== 'boolean' ||
      typeof options.signal.addEventListener !== 'function' ||
      typeof options.signal.removeEventListener !== 'function')
  ) {
    throw new TypeError(
      'getRemoteConfiguration "signal" must be an AbortSignal.',
    );
  }

  if (options.baseUrl !== undefined && typeof options.baseUrl !== 'string') {
    throw new TypeError(
      'getRemoteConfiguration "baseUrl" must be a valid http(s) URL.',
    );
  }

  return {
    token: options.token,
    publishedKey: options.publishedKey,
    signal: options.signal,
    timeoutMs,
    baseUrl: options.baseUrl,
  };
}
