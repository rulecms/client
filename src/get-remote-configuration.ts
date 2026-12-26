import { buildRequestUrl } from './build-request-url';
import { fetchRemoteConfiguration } from './fetch-remote-configuration';
import { RemoteConfigurationError } from './remote-configuration-error';
import type {
  GetRemoteConfigurationOptions,
  RemoteConfigurationJson,
  RemoteConfigurationResult,
} from './types';
import { validateOptions } from './validate-options';

interface Waiter {
  resolve: (value: RemoteConfigurationResult<unknown>) => void;
  reject: (error: unknown) => void;
  cleanup: () => void;
}

interface InFlightEntry {
  controller: AbortController;
  waiters: Set<Waiter>;
}

const inFlight = new Map<string, InFlightEntry>();

export async function getRemoteConfiguration<T = RemoteConfigurationJson>(
  options: GetRemoteConfigurationOptions,
): Promise<RemoteConfigurationResult<T>> {
  const validated = validateOptions(options);
  const { url, normalizedBaseUrl } = buildRequestUrl(validated);

  if (validated.signal?.aborted) {
    throw new RemoteConfigurationError(
      'The remote configuration request was aborted.',
      { status: null, code: 'ABORTED' },
    );
  }

  const dedupeKey = JSON.stringify([
    normalizedBaseUrl,
    validated.token,
    validated.publishedKey,
  ]);

  let entry = inFlight.get(dedupeKey);
  const isNewEntry = !entry;
  if (!entry) {
    entry = {
      controller: new AbortController(),
      waiters: new Set<Waiter>(),
    };
    inFlight.set(dedupeKey, entry);
  }

  const activeEntry = entry;

  return new Promise<RemoteConfigurationResult<T>>((resolve, reject) => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let removeAbortListener: (() => void) | null = null;

    const cleanup = (): void => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (removeAbortListener !== null) {
        removeAbortListener();
        removeAbortListener = null;
      }
    };

    const waiter: Waiter = {
      resolve: (value) => resolve(value as RemoteConfigurationResult<T>),
      reject,
      cleanup,
    };

    const detachAndReject = (error: RemoteConfigurationError): void => {
      cleanup();
      activeEntry.waiters.delete(waiter);
      if (activeEntry.waiters.size === 0) {
        inFlight.delete(dedupeKey);
        activeEntry.controller.abort();
      }
      reject(error);
    };

    activeEntry.waiters.add(waiter);

    timerId = setTimeout(() => {
      timerId = null;
      detachAndReject(
        new RemoteConfigurationError(
          'The remote configuration request timed out.',
          { status: null, code: 'TIMEOUT' },
        ),
      );
    }, validated.timeoutMs);

    if (validated.signal) {
      const signal = validated.signal;
      const onAbort = (): void => {
        detachAndReject(
          new RemoteConfigurationError(
            'The remote configuration request was aborted.',
            { status: null, code: 'ABORTED' },
          ),
        );
      };
      signal.addEventListener('abort', onAbort, { once: true });
      removeAbortListener = () => {
        signal.removeEventListener('abort', onAbort);
      };
    }

    if (isNewEntry) {
      fetchRemoteConfiguration(
        url,
        validated.token,
        activeEntry.controller.signal,
      ).then(
        (result) => {
          if (inFlight.get(dedupeKey) === activeEntry) {
            inFlight.delete(dedupeKey);
          }
          const pending = Array.from(activeEntry.waiters);
          activeEntry.waiters.clear();
          for (const pendingWaiter of pending) {
            pendingWaiter.cleanup();
            pendingWaiter.resolve(result);
          }
        },
        (error) => {
          if (inFlight.get(dedupeKey) === activeEntry) {
            inFlight.delete(dedupeKey);
          }
          const pending = Array.from(activeEntry.waiters);
          activeEntry.waiters.clear();
          for (const pendingWaiter of pending) {
            pendingWaiter.cleanup();
            pendingWaiter.reject(error);
          }
        },
      );
    }
  });
}
