import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const SAMPLE_RESPONSE = {
  success: true,
  data: {
    publishedKey: 'env1---smoke',
    key: 'smoke',
    name: 'Smoke Config',
    version: '1.0.0',
    environmentName: 'Production',
    configuration: { ok: true },
    lastPublishedAt: '2026-12-25T00:00:00.000Z',
  },
};

async function verifyModule(label, mod) {
  const exportedKeys = Object.keys(mod).sort();
  assert.deepEqual(
    exportedKeys,
    ['RemoteConfigurationError', 'getRemoteConfiguration'],
    `${label}: unexpected exports: ${exportedKeys.join(', ')}`,
  );
  assert.equal(typeof mod.getRemoteConfiguration, 'function');
  assert.equal(typeof mod.RemoteConfigurationError, 'function');

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      assert.equal(
        url,
        'https://widget-cache.rulecms.com/api/v1/c/remote-configuration/get?token=smoke_tok&publishedKey=env1---smoke',
      );
      return new Response(JSON.stringify(SAMPLE_RESPONSE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const result = await mod.getRemoteConfiguration({
      token: 'smoke_tok',
      publishedKey: 'env1---smoke',
    });
    assert.deepEqual(result, SAMPLE_RESPONSE.data);

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: 'Configuration not found',
          code: 'CONFIGURATION_NOT_FOUND',
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );

    await assert.rejects(
      () =>
        mod.getRemoteConfiguration({
          token: 'smoke_tok',
          publishedKey: 'env1---missing',
        }),
      (err) => {
        assert.ok(err instanceof mod.RemoteConfigurationError);
        assert.equal(err.status, 404);
        assert.equal(err.code, 'CONFIGURATION_NOT_FOUND');
        assert.ok(!err.message.includes('smoke_tok'));
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const esmByPackage = await import('@rulecms/client');
const esmByPath = await import('../dist/index.js');
const cjsByPackage = require('@rulecms/client');
const cjsByPath = require('../dist/index.cjs');

await verifyModule('ESM (@rulecms/client)', esmByPackage);
await verifyModule('ESM (dist/index.js)', esmByPath);
await verifyModule('CJS (@rulecms/client)', cjsByPackage);
await verifyModule('CJS (dist/index.cjs)', cjsByPath);

console.log('Built ESM and CJS outputs verified successfully.');
