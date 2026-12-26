export function redactToken(text: string, token: string): string {
  if (token.length === 0) {
    return text;
  }

  const encoded = encodeURIComponent(token);
  const formEncoded = new URLSearchParams([['t', token]]).toString().slice(2);
  const candidates = new Set([token, encoded, formEncoded]);

  let result = text;
  for (const candidate of candidates) {
    result = result.split(candidate).join('[REDACTED]');
  }
  return result;
}
