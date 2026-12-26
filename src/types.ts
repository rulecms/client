export type RemoteConfigurationJson = Record<string, unknown> | unknown[];

export type RemoteConfigurationClientErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'INVALID_RESPONSE';

export type RemoteConfigurationServerErrorCode =
  | 'BAD_REQUEST'
  | 'TOKEN_MISSING'
  | 'TOKEN_INVALID'
  | 'ENVIRONMENT_MISMATCH'
  | 'CONFIGURATION_NOT_FOUND'
  | 'ORIGIN_ERROR'
  | 'ORIGIN_TIMEOUT'
  | 'UNAVAILABLE'
  | 'INTERNAL';

export type RemoteConfigurationErrorCode =
  | RemoteConfigurationClientErrorCode
  | RemoteConfigurationServerErrorCode
  | (string & {});

export interface RemoteConfigurationErrorOptions {
  status: number | null;
  code: RemoteConfigurationErrorCode;
}

export interface GetRemoteConfigurationOptions {
  token: string;
  publishedKey: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: string;
}

export interface RemoteConfigurationResult<T = RemoteConfigurationJson> {
  configuration: T;
  version: string;
  key: string;
  publishedKey: string;
  name: string;
  environmentName: string;
  lastPublishedAt: string;
}

export interface ValidatedRemoteConfigurationOptions {
  token: string;
  publishedKey: string;
  signal?: AbortSignal;
  timeoutMs: number;
  baseUrl?: string;
}
