// Callers can pass release directly to an abort listener or a React cleanup.
class ObjectUrlLease {
  readonly url: string;
  private released = false;

  constructor(source: Blob | MediaSource) {
    this.url = URL.createObjectURL(source);
  }

  readonly release = () => {
    if (this.released) return;
    this.released = true;
    URL.revokeObjectURL(this.url);
  };
}

export function leaseObjectUrl(source: Blob | MediaSource) {
  return new ObjectUrlLease(source);
}

export async function withObjectUrl<T>(source: Blob, read: (url: string) => Promise<T>) {
  const lease = leaseObjectUrl(source);
  try { return await read(lease.url); }
  finally { lease.release(); }
}

type Attachment = { dataUrl: string };

/** A sent attachment remains playable until its last message leaves history. */
export function releaseUnusedAttachments(
  leases: Map<string, () => void>,
  drafts: readonly Attachment[],
  messages: readonly {attachments?: readonly Attachment[]}[],
) {
  if (!leases.size) return;
  const retained = new Set(drafts.map(file => file.dataUrl));
  for (const message of messages) {
    message.attachments?.forEach(file => retained.add(file.dataUrl));
  }
  for (const [url, release] of leases) {
    if (retained.has(url)) continue;
    leases.delete(url);
    release();
  }
}
