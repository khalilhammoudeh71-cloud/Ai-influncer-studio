type Session = { socket: string; reactionTicket?: string; audioSampleRate?: number };

// A viewer can connect as soon as the server assigns the room. A single
// request owns both stages, including when the proxy buffers the response.
// Keep consuming it after hang-up so the caller can terminate a late socket.
export async function readAvatarSession(response: Response, join: (url: string, token: string) => void): Promise<Session> {
  function viewer(data: { url: string; token: string }) {
    if (!data?.url?.startsWith('wss://') || !data.token) throw Error('Missing viewer grant');
    join(data.url, data.token);
  }
  function session(data: Session) {
    if (!data?.socket?.startsWith('wss://')) throw Error('Missing video session');
    return data;
  }
  if (!response.headers.get('Content-Type')?.startsWith('application/x-ndjson')) {
    const data = await response.json();
    viewer(data);
    return session(data);
  }
  const reader = response.body?.getReader();
  if (!reader) throw Error('Missing session response');
  const decoder = new TextDecoder();
  let buffer = '', joined = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      if (buffer.length > 65536) throw Error('Unexpected session response');
      const end = buffer.indexOf('\n');
      if (!joined && end >= 0) {
        viewer(JSON.parse(buffer.slice(0, end)));
        buffer = buffer.slice(end + 1);
        joined = true;
      }
      if (done) break;
    }
    if (!joined || !buffer.trim()) throw Error('Incomplete session response');
    return session(JSON.parse(buffer));
  } finally {
    reader.releaseLock();
  }
}
