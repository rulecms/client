import { describe, expect, it } from 'vitest';
import * as client from './index';

describe('package entry exports', () => {
  it('exports only getRemoteConfiguration and RemoteConfigurationError at runtime', () => {
    expect(Object.keys(client).sort()).toEqual([
      'RemoteConfigurationError',
      'getRemoteConfiguration',
    ]);
    expect(typeof client.getRemoteConfiguration).toBe('function');
    expect(typeof client.RemoteConfigurationError).toBe('function');
  });
});
