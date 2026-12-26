import { describe, expect, it } from 'vitest';
import { redactToken } from './redact-token';

describe('redactToken', () => {
  it('returns the original text when token is empty', () => {
    expect(redactToken('some error message', '')).toBe('some error message');
  });

  it('redacts raw, URI-encoded, and form-encoded occurrences of the token', () => {
    const token = 'dev.sec+ret/val ue=1';
    const encoded = encodeURIComponent(token);
    const formEncoded = new URLSearchParams([['t', token]])
      .toString()
      .slice(2);

    const text = `Failed: raw=${token} uri=${encoded} form=${formEncoded} again=${token}`;
    const redacted = redactToken(text, token);

    expect(redacted).toBe(
      'Failed: raw=[REDACTED] uri=[REDACTED] form=[REDACTED] again=[REDACTED]',
    );
    expect(redacted).not.toContain(token);
    expect(redacted).not.toContain(encoded);
    expect(redacted).not.toContain(formEncoded);
  });
});
