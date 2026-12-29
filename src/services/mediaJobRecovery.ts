// Only use this for an already saved job. Never replay a paid submission.
export function canRecheckJob(error: any) {
  if (error?.job) return false;
  if (error?.status) return [408,429].includes(error.status) || error.status >= 500;
  return ['AbortError','TimeoutError','SyntaxError'].includes(error?.name) ||
    /network|fetch|load failed|timed? ?out|connection lost/i.test(error?.message || '');
}

export function waitForConnection(ms: number) {
  return new Promise<void>(resolve => {
    function resume() {
      clearTimeout(timer);
      window.removeEventListener('online', resume);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', visible);
      resolve();
    }
    function visible() { if (!document.hidden) resume(); }
    const timer = setTimeout(resume, ms);
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', visible);
  });
}

export async function readSavedJob<T>(read:()=>Promise<T>, deadline:number, pause=waitForConnection):Promise<T> {
  let delay = 1000;
  for (;;) {
    try { return await read(); }
    catch (error) {
      if (!canRecheckJob(error)) throw error;
      if (Date.now() >= deadline) throw new Error('Unable to reconnect. Check the saved job in Jobs before starting another render.');
      await pause(delay);
      delay = Math.min(10000, delay * 2);
    }
  }
}
