/** For generated lists without record IDs. Unrelated insertions never shift a
 * row's identity. Identical values are distinguished within their own group. */
export function keyedRows<T>(items: readonly T[] | undefined | null, identity: (item:T) => string) {
  const seen = new Map<string,number>();
  return (items ?? []).map(value => {
    const id = identity(value);
    const occurrence = seen.get(id) ?? 0;
    seen.set(id, occurrence + 1);
    return {value, rowKey: occurrence + ':' + id};
  });
}
