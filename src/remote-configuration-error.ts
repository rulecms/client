import type {
  RemoteConfigurationErrorCode,
  RemoteConfigurationErrorOptions,
} from './types';

export class RemoteConfigurationError extends Error {
  readonly status: number | null;
  readonly code: RemoteConfigurationErrorCode;

  constructor(message: string, options: RemoteConfigurationErrorOptions) {
    super(message);
    this.name = 'RemoteConfigurationError';
    this.status = options.status;
    this.code = options.code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
