import { useSyncExternalStore } from 'react';

function subscribe(update: () => void) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

const readOnline = () => navigator.onLine;

export default function ConnectionStatus() {
  const online = useSyncExternalStore(subscribe, readOnline, () => true);
  return online ? null : (
    <div role="status" className="shrink-0 border-b border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm text-[var(--text-primary)]">
      You appear to be offline. Calls, AI replies and uploads need a connection.
    </div>
  );
}
