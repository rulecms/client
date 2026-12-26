export const DEFAULT_PUBLISHED_BASE_URL = 'https://widget-cache.rulecms.com';
export const DEFAULT_DEV_BASE_URL = 'https://rulecms.com';

const PUBLISHED_ENDPOINT_PATH = '/api/v1/c/remote-configuration/get';
const DEV_ENDPOINT_PATH = '/api/v1/c/dev/remote-configuration/get';

export interface BuiltRequestUrl {
  url: string;
  normalizedBaseUrl: string;
}

export function buildRequestUrl(options: {
  token: string;
  publishedKey: string;
  baseUrl?: string;
}): BuiltRequestUrl {
  const isDevToken = options.token.startsWith('dev.');
  const rawBaseUrl =
    options.baseUrl ??
    (isDevToken ? DEFAULT_DEV_BASE_URL : DEFAULT_PUBLISHED_BASE_URL);

  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new TypeError(
      'getRemoteConfiguration "baseUrl" must be a valid http(s) URL.',
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new TypeError(
      'getRemoteConfiguration "baseUrl" must be a valid http(s) URL.',
    );
  }

  const basePath = parsed.pathname.replace(/\/+$/, '');
  const normalizedBaseUrl = `${parsed.origin}${basePath}`;
  const endpointPath = isDevToken ? DEV_ENDPOINT_PATH : PUBLISHED_ENDPOINT_PATH;
  const keyParam = isDevToken ? 'configurationKey' : 'publishedKey';

  const requestUrl = new URL(`${normalizedBaseUrl}${endpointPath}`);
  requestUrl.searchParams.set('token', options.token);
  requestUrl.searchParams.set(keyParam, options.publishedKey);

  return {
    url: requestUrl.toString(),
    normalizedBaseUrl,
  };
}
