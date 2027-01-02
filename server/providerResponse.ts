// Never accept a success-shaped payload from a failed HTTP request.
export async function providerFailure(response: Response) {
  const data = await response.json().catch(() => null);
  return providerFailureForStatus(response.status, data);
}

export function providerFailureForStatus(status: number, data: {error?: {message?: unknown} | string, message?: unknown} | null) {
  const detail = String((typeof data?.error === "string" ? data.error : data?.error?.message) ?? data?.message ?? '');
  // Provider payloads may contain request data. Return only a safe classification.
  const cause = /moderation|policy|safety|content filter|sensitive|flagged/i.test(detail)
    ? 'Provider content policy rejection'
    : status === 402 || /credit|billing/i.test(detail) ? 'Insufficient provider credits'
    : status === 401 || status === 403 ? 'Provider authorization failed'
    : status === 429 ? 'Provider rate limit reached'
    : status >= 400 && status < 500 && status !== 408 ? 'Provider rejected the request'
    : 'Provider unavailable';
  return Object.assign(new Error(cause + ' (HTTP ' + status + ')'), {status});
}

export function requirePredictionHost(input: string) {
  const url = new URL(input);
  if (url.origin !== 'https://api.wavespeed.ai' || url.username || url.password) {
    throw new Error('Unexpected prediction host');
  }
}

/** An image request can only produce an image. Never start a second paid
 * request to a text model when the image provider fails. */
export async function readGeneratedImage(response: Response): Promise<string> {
  if (!response.ok) throw await providerFailure(response);
  const payload = await response.json().catch(() => null);
  const image = payload?.data?.[0];
  if (typeof image?.url === 'string' && /^https:\/\//i.test(image.url)) return image.url;
  if (typeof image?.b64_json === 'string' && image.b64_json.trim()) {
    return 'data:image/jpeg;base64,' + image.b64_json;
  }
  throw new Error('Image provider returned no usable image.');
}
