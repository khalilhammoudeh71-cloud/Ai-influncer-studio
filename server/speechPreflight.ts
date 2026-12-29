import { SelectedSpeechError } from './selectedSpeech';

export function databaseTimeout(error: unknown) {
  const failure = (error as any)?.cause ?? error;
  return failure?.code === '57014' || failure?.message === 'timeout exceeded when trying to connect' ||
    failure?.message === 'Connection terminated due to connection timeout';
}

// Only wrap read-only checks. Provider requests and credit operations must never replay.
export async function speechPreflight<T>(check: () => Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  try {
    return await check();
  } catch (error) {
    if (!databaseTimeout(error)) throw error;
    signal.throwIfAborted();
    try {
      return await check();
    } catch (retryError) {
      if (!databaseTimeout(retryError)) throw retryError;
      throw new SelectedSpeechError('Studio timed out checking your voice. Your clone is unchanged. Please try again.', 503);
    }
  }
}
