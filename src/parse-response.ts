import { redactToken } from './redact-token';
import { RemoteConfigurationError } from './remote-configuration-error';
import type { RemoteConfigurationResult } from './types';

export async function parseResponse<T>(
  response: Response,
  token: string,
): Promise<RemoteConfigurationResult<T>> {
  let rawBody: string;
  try {
    rawBody = await response.text();
  } catch {
    throw new RemoteConfigurationError(
      'Network error while reading remote configuration response.',
      { status: null, code: 'NETWORK_ERROR' },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    const message = response.ok
      ? 'Remote configuration response was not valid JSON.'
      : `Remote configuration request failed with status ${response.status}.`;
    throw new RemoteConfigurationError(message, {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    const message = response.ok
      ? 'Remote configuration response had an unexpected format.'
      : `Remote configuration request failed with status ${response.status}.`;
    throw new RemoteConfigurationError(message, {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  const body = parsed as Record<string, unknown>;

  if (!response.ok || body.success === false) {
    const serverCode =
      typeof body.code === 'string' && body.code.trim().length > 0
        ? redactToken(body.code.trim(), token)
        : null;
    const serverMessage =
      typeof body.error === 'string' && body.error.trim().length > 0
        ? redactToken(body.error.trim(), token)
        : null;

    if (serverCode !== null) {
      throw new RemoteConfigurationError(
        serverMessage ??
          `Remote configuration request failed with status ${response.status} (${serverCode}).`,
        { status: response.status, code: serverCode },
      );
    }

    throw new RemoteConfigurationError(
      serverMessage ??
        `Remote configuration request failed with status ${response.status}.`,
      { status: response.status, code: 'INVALID_RESPONSE' },
    );
  }

  if (body.success !== true) {
    throw new RemoteConfigurationError(
      'Remote configuration response had an unexpected format.',
      { status: response.status, code: 'INVALID_RESPONSE' },
    );
  }

  if (
    typeof body.data !== 'object' ||
    body.data === null ||
    Array.isArray(body.data)
  ) {
    throw new RemoteConfigurationError(
      'Remote configuration response data is missing required fields.',
      { status: response.status, code: 'INVALID_RESPONSE' },
    );
  }

  const data = body.data as Record<string, unknown>;
  if (
    typeof data.publishedKey !== 'string' ||
    typeof data.key !== 'string' ||
    typeof data.name !== 'string' ||
    typeof data.version !== 'string' ||
    typeof data.environmentName !== 'string' ||
    typeof data.lastPublishedAt !== 'string' ||
    typeof data.configuration !== 'object' ||
    data.configuration === null
  ) {
    throw new RemoteConfigurationError(
      'Remote configuration response data is missing required fields.',
      { status: response.status, code: 'INVALID_RESPONSE' },
    );
  }

  return {
    configuration: data.configuration as T,
    version: data.version,
    key: data.key,
    publishedKey: data.publishedKey,
    name: data.name,
    environmentName: data.environmentName,
    lastPublishedAt: data.lastPublishedAt,
  };
}
