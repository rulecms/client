import { describe, expect, it } from 'vitest';
import { parseResponse } from './parse-response';
import { RemoteConfigurationError } from './remote-configuration-error';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const VALID_DATA = {
  publishedKey: 'env1---feature-flags',
  key: 'feature-flags',
  name: 'Feature Flags',
  version: '1.0.3',
  environmentName: 'Production',
  configuration: { darkMode: true, maxItems: 10 },
  lastPublishedAt: '2026-12-25T00:00:00.000Z',
};

describe('parseResponse', () => {
  it('parses a valid published response with object configuration', async () => {
    const result = await parseResponse<{ darkMode: boolean; maxItems: number }>(
      jsonResponse({ success: true, data: VALID_DATA }),
      'tok_secret',
    );

    expect(result).toEqual(VALID_DATA);
  });

  it('parses a valid response with array configuration and empty dev lastPublishedAt', async () => {
    const devData = {
      ...VALID_DATA,
      publishedKey: 'feature-flags',
      environmentName: 'Development',
      configuration: ['a', 'b', 'c'],
      lastPublishedAt: '',
    };

    const result = await parseResponse<string[]>(
      jsonResponse({ success: true, data: devData }),
      'dev.secret',
    );

    expect(result).toEqual(devData);
  });

  it.each([
    [400, 'BAD_REQUEST', 'Missing publishedKey'],
    [401, 'TOKEN_MISSING', 'Token is required'],
    [403, 'ENVIRONMENT_MISMATCH', 'Token does not match environment'],
    [404, 'TOKEN_INVALID', 'Invalid token'],
    [404, 'CONFIGURATION_NOT_FOUND', 'Configuration not found'],
    [500, 'INTERNAL', 'Internal error'],
    [502, 'ORIGIN_ERROR', 'Origin failed'],
    [503, 'UNAVAILABLE', 'Service unavailable'],
    [504, 'ORIGIN_TIMEOUT', 'Origin timed out'],
  ])(
    'maps HTTP %i with server code %s to RemoteConfigurationError',
    async (status, code, errorMessage) => {
      await expect(
        parseResponse(
          jsonResponse({ success: false, error: errorMessage, code }, status),
          'tok_secret',
        ),
      ).rejects.toMatchObject({
        name: 'RemoteConfigurationError',
        status,
        code,
        message: errorMessage,
      });
    },
  );

  it('uses fallback message when server sends code without error text', async () => {
    await expect(
      parseResponse(
        jsonResponse({ success: false, code: 'UNAVAILABLE' }, 503),
        'tok_secret',
      ),
    ).rejects.toMatchObject({
      status: 503,
      code: 'UNAVAILABLE',
      message: 'Remote configuration request failed with status 503 (UNAVAILABLE).',
    });
  });

  it('uses INVALID_RESPONSE when error response omits server code', async () => {
    await expect(
      parseResponse(
        jsonResponse({ success: false, error: 'Gateway failed' }, 502),
        'tok_secret',
      ),
    ).rejects.toMatchObject({
      status: 502,
      code: 'INVALID_RESPONSE',
      message: 'Gateway failed',
    });

    await expect(
      parseResponse(jsonResponse({ success: false }, 500), 'tok_secret'),
    ).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
      message: 'Remote configuration request failed with status 500.',
    });
  });

  it('handles HTTP 200 with success: false as an error', async () => {
    await expect(
      parseResponse(
        jsonResponse(
          { success: false, error: 'Rejected', code: 'BAD_REQUEST' },
          200,
        ),
        'tok_secret',
      ),
    ).rejects.toMatchObject({
      status: 200,
      code: 'BAD_REQUEST',
      message: 'Rejected',
    });
  });

  it('redacts raw and URL-encoded tokens if echoed by server error or code', async () => {
    const token = 'dev.super+secret/token=42';
    const encoded = encodeURIComponent(token);

    let caught: unknown;
    try {
      await parseResponse(
        jsonResponse(
          {
            success: false,
            error: `Bad request for https://rulecms.com/api?token=${encoded} (${token})`,
            code: `ERR_${token}`,
          },
          400,
        ),
        token,
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(RemoteConfigurationError);
    const err = caught as RemoteConfigurationError;
    expect(err.message).not.toContain(token);
    expect(err.message).not.toContain(encoded);
    expect(err.code).not.toContain(token);
    expect(err.message).toContain('[REDACTED]');
  });

  it('throws INVALID_RESPONSE for non-JSON responses on both 2xx and error statuses', async () => {
    await expect(
      parseResponse(new Response('<html>oops</html>', { status: 200 }), 'tok'),
    ).rejects.toMatchObject({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Remote configuration response was not valid JSON.',
    });

    await expect(
      parseResponse(new Response('<html>502</html>', { status: 502 }), 'tok'),
    ).rejects.toMatchObject({
      status: 502,
      code: 'INVALID_RESPONSE',
      message: 'Remote configuration request failed with status 502.',
    });
  });

  it('throws INVALID_RESPONSE for non-object JSON payloads', async () => {
    await expect(
      parseResponse(jsonResponse(['not', 'object'], 200), 'tok'),
    ).rejects.toMatchObject({
      status: 200,
      code: 'INVALID_RESPONSE',
    });

    await expect(
      parseResponse(jsonResponse(null, 500), 'tok'),
    ).rejects.toMatchObject({
      status: 500,
      code: 'INVALID_RESPONSE',
    });
  });

  it('throws INVALID_RESPONSE when success is not true or data is malformed', async () => {
    await expect(
      parseResponse(jsonResponse({ data: VALID_DATA }, 200), 'tok'),
    ).rejects.toMatchObject({
      status: 200,
      code: 'INVALID_RESPONSE',
    });

    for (const badData of [null, undefined, [], 'str']) {
      await expect(
        parseResponse(jsonResponse({ success: true, data: badData }, 200), 'tok'),
      ).rejects.toMatchObject({
        status: 200,
        code: 'INVALID_RESPONSE',
      });
    }

    const requiredStringFields = [
      'publishedKey',
      'key',
      'name',
      'version',
      'environmentName',
      'lastPublishedAt',
    ] as const;

    for (const field of requiredStringFields) {
      await expect(
        parseResponse(
          jsonResponse(
            { success: true, data: { ...VALID_DATA, [field]: 123 } },
            200,
          ),
          'tok',
        ),
      ).rejects.toMatchObject({
        status: 200,
        code: 'INVALID_RESPONSE',
      });
    }

    for (const badConfig of [null, undefined, 'string', 42, true]) {
      await expect(
        parseResponse(
          jsonResponse(
            { success: true, data: { ...VALID_DATA, configuration: badConfig } },
            200,
          ),
          'tok',
        ),
      ).rejects.toMatchObject({
        status: 200,
        code: 'INVALID_RESPONSE',
      });
    }
  });

  it('throws NETWORK_ERROR when reading response body fails', async () => {
    const brokenResponse = {
      ok: true,
      status: 200,
      text: () => Promise.reject(new Error('stream reset')),
    } as unknown as Response;

    await expect(
      parseResponse(brokenResponse, 'tok_secret'),
    ).rejects.toMatchObject({
      status: null,
      code: 'NETWORK_ERROR',
    });
  });
});
