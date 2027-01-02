/** Start the next operation only after its predecessor succeeds. A rejection
 * stops the queue before further charges, downloads or writes are attempted. */
export function runInOrder<T>(items: readonly T[], run: (item: T, index: number) => Promise<void>) {
  return items.reduce<Promise<void>>(
    (previous, item, index) => previous.then(() => run(item, index)),
    Promise.resolve()
  );
}
