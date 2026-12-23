// This retry is restricted to catalog reads. Never replay a paid generation.
export async function readEditorCatalog<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'TimeoutError') throw error;
    return read();
  }
}
