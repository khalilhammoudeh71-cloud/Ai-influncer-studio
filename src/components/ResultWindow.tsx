import {useState, type ReactNode} from 'react';

const PAGE_SIZE = 48;

/** Limit expensive cards, while the parent keeps the complete set for filtering and selection. */
export default function ResultWindow<T>({items, label, children}: {
  items: readonly T[];
  label: string;
  children: (visible: T[]) => ReactNode;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  return <>
    {children(items.slice(0, limit))}
    {limit < items.length && (
      <button type="button" onClick={() => setLimit(value => value + PAGE_SIZE)}
        className="mx-auto my-4 block min-h-11 rounded-xl border border-white/20 px-4 py-2 text-sm font-semibold text-[var(--accent-primary)]">
        Show more {label} ({limit.toLocaleString()} of {items.length.toLocaleString()})
      </button>
    )}
  </>;
}
