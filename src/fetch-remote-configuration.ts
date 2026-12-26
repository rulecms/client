import { parseResponse } from './parse-response';
import { RemoteConfigurationError } from './remote-configuration-error';
import type { RemoteConfigurationResult } from './types';

export async function fetchRemoteConfiguration(
  url: string,
  token: string,
  signal: AbortSignal,
): Promise<RemoteConfigurationResult<unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal,
    });
  } catch {
    throw new RemoteConfigurationError(
      'Network error while fetching remote configuration.',
      { status: null, code: 'NETWORK_ERROR' },
    );
  }

  return parseResponse(response, token);
}
