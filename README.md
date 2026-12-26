# @rulecms/client

`@rulecms/client` reads a published remote configuration from RuleCMS.

Version 1.0.0 exports one function, `getRemoteConfiguration`, and one error class, `RemoteConfigurationError`. The package has no runtime dependencies. It runs in browsers. `package.json` lists Node.js `^20.0.0 || >=22.0.0`.

Anyone who holds the token can read the values. Do not store secrets in a remote configuration.

## Install

```bash
npm install @rulecms/client
```

## Minimal example

```ts
import { getRemoteConfiguration } from '@rulecms/client';

const result = await getRemoteConfiguration({
  token: 'your-token',
  publishedKey: 'env-123---app-flags',
});

console.log(result.configuration);
console.log(result.version);
```

A staging or production token reads from `https://widget-cache.rulecms.com`. The `publishedKey` is `{environmentId}---{key}`.

## TypeScript generics

`configuration` is typed as a JSON object or array by default. Pass a type argument when you know the shape:

```ts
import { getRemoteConfiguration } from '@rulecms/client';

interface AppFlags {
  darkMode: boolean;
  maxItems: number;
}

const result = await getRemoteConfiguration<AppFlags>({
  token: 'your-token',
  publishedKey: 'env-123---app-flags',
});

const enabled = result.configuration.darkMode;
```

The generic is a caller assertion. The client does not check the value against that type.

## Options

```ts
getRemoteConfiguration(options: {
  token: string;
  publishedKey: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  baseUrl?: string;
}): Promise<RemoteConfigurationResult<T>>
```

| Option | Required | Meaning |
|--------|----------|---------|
| `token` | Yes | Client token. A token that starts with `dev.` is a Development token. |
| `publishedKey` | Yes | Published key for staging or production. With a `dev.` token, pass the configuration key. The client sends that value as `configurationKey`. |
| `signal` | No | `AbortSignal`. Aborting it rejects that call with code `ABORTED`. |
| `timeoutMs` | No | Per-call timeout in milliseconds. Default `10000`. Must be a positive finite number. |
| `baseUrl` | No | Override for the default host. Must be an `http` or `https` URL. A path prefix is kept. Trailing slashes are stripped. |

Bad arguments throw `TypeError` before any request is sent. That includes a missing options object, a blank `token` or `publishedKey`, an invalid `timeoutMs`, a `signal` that is not an `AbortSignal`, and a `baseUrl` that is not a valid `http(s)` URL.

## Result

A successful call resolves to:

```ts
{
  configuration: T;
  version: string;
  key: string;
  publishedKey: string;
  name: string;
  environmentName: string;
  lastPublishedAt: string;
}
```

`configuration` is the JSON object or array stored for that key.

## Development reads

A token that starts with `dev.` is sent to RuleCMS, not to the cache service:

```ts
import { getRemoteConfiguration } from '@rulecms/client';

const result = await getRemoteConfiguration({
  token: 'dev.your-token',
  publishedKey: 'app-flags',
});
```

The default Development host is `https://rulecms.com`. The client sends `publishedKey` as the `configurationKey` query parameter. Development reads return the current draft. In that response, `publishedKey` is the bare key and `lastPublishedAt` is an empty string.

## Shared in-flight requests

Simultaneous calls with the same `token`, `publishedKey`, and normalized `baseUrl` share one HTTP request. Each caller still has its own `timeoutMs` and `signal`.

Those callers receive the same result object. Do not modify it.

The shared request stays open while at least one caller is still waiting. If every caller aborts or times out, the client aborts the HTTP request. After the shared request settles, the next call starts a new request. The client does not keep a result cache.

## Errors

Request failures throw `RemoteConfigurationError`. The error has `status` and `code`. `status` is the HTTP status, or `null` when no response arrived.

The client never logs the token. If a server error message or code contains the token, the client replaces that text with `[REDACTED]`.

```ts
import {
  getRemoteConfiguration,
  RemoteConfigurationError,
} from '@rulecms/client';

try {
  await getRemoteConfiguration({
    token: 'your-token',
    publishedKey: 'env-123---app-flags',
  });
} catch (error) {
  if (error instanceof TypeError) {
    // Bad arguments.
  } else if (error instanceof RemoteConfigurationError) {
    console.error(error.code, error.status, error.message);
  } else {
    throw error;
  }
}
```

### Codes from the client

| Code | When |
|------|------|
| `NETWORK_ERROR` | `fetch` failed, or the response body could not be read. |
| `TIMEOUT` | This call exceeded `timeoutMs`. |
| `ABORTED` | This call's `signal` was already aborted, or it aborted while waiting. |
| `INVALID_RESPONSE` | The body was not the expected JSON, or an error body had no `code`. |

### Codes from the server

| Status | Code | When |
|--------|------|------|
| 400 | `BAD_REQUEST` | Missing or invalid query parameters. |
| 401 | `TOKEN_MISSING` | `token` is missing or empty. |
| 404 | `TOKEN_INVALID` | The token is unknown or disabled. |
| 403 | `ENVIRONMENT_MISMATCH` | The key is not in the token's environment. |
| 404 | `CONFIGURATION_NOT_FOUND` | No published configuration exists for that key. |
| 502 | `ORIGIN_ERROR` | The cache service could not read RuleCMS. |
| 504 | `ORIGIN_TIMEOUT` | The RuleCMS read timed out. |
| 503 | `UNAVAILABLE` | The configuration could not be served. |
| 500 | `INTERNAL` | Unexpected server error. |

A server may send another `code` string. The client copies that string onto `RemoteConfigurationError.code`.

## `import` and `require`

ES modules:

```js
import { getRemoteConfiguration, RemoteConfigurationError } from '@rulecms/client';

const result = await getRemoteConfiguration({
  token: 'your-token',
  publishedKey: 'env-123---app-flags',
});
```

CommonJS:

```js
const { getRemoteConfiguration, RemoteConfigurationError } = require('@rulecms/client');

getRemoteConfiguration({
  token: 'your-token',
  publishedKey: 'env-123---app-flags',
}).then((result) => {
  console.log(result.version);
});
```

## Upgrading to 1.0.0

Version 1.0.0 removes:

- `getConfigurationByKey`
- `initialize`
- `add`
- `subtract`

Replace configuration reads with `getRemoteConfiguration`.

## Commands

- `npm test` — run tests
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript check
- `npm run build` — compile ESM, CommonJS, and type declarations into `dist`
- `npm run verify` — tests, lint, typecheck, build, and a check of the built files

## Publishing

Follow `__docs__/RUNBOOK_version-bump-and-release.md`.

Push the version tag. GitHub Actions publishes through trusted publishing. Do not run `npm publish` locally.

```bash
git push && git push --tags
npm view @rulecms/client version
```
