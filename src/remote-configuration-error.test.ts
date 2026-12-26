import { describe, expect, it } from 'vitest';
import { RemoteConfigurationError } from './remote-configuration-error';

describe('RemoteConfigurationError', () => {
  it('sets name, message, status, and code with a numeric status', () => {
    const error = new RemoteConfigurationError('Not found', {
      status: 404,
      code: 'CONFIGURATION_NOT_FOUND',
    });

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(RemoteConfigurationError);
    expect(error.name).toBe('RemoteConfigurationError');
    expect(error.message).toBe('Not found');
    expect(error.status).toBe(404);
    expect(error.code).toBe('CONFIGURATION_NOT_FOUND');
  });

  it('supports null status when no response arrived', () => {
    const error = new RemoteConfigurationError('Timed out', {
      status: null,
      code: 'TIMEOUT',
    });

    expect(error).toBeInstanceOf(RemoteConfigurationError);
    expect(error.status).toBeNull();
    expect(error.code).toBe('TIMEOUT');
  });
});
