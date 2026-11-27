"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface ProgressiveGridProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => ReactNode;
  keyExtractor: (item: T) => string;
  initialCount?: number;
  batchSize?: number;
  className?: string;
}

/**
 * Progressive IntersectionObserver Batch Grid.
 * Prevents mounting 100-300+ heavy glass cards and decoding logos all at once
 * on mobile browsers and low-RAM devices.
 */
export function ProgressiveGrid<T>({
  items,
  renderItem,
  keyExtractor,
  initialCount = 24,
  batchSize = 24,
  className = "grid grid-cols-2 gap-2.5 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6",
}: ProgressiveGridProps<T>) {
  const [visibleCount, setVisibleCount] = useState(initialCount);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(initialCount);
  }, [items, initialCount]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || visibleCount >= items.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + batchSize, items.length));
        }
      },
      { rootMargin: "500px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [items.length, visibleCount, batchSize]);

  const visible = items.slice(0, visibleCount);

  return (
    <div>
      <div className={className}>
        {visible.map((item, idx) => (
          <div key={keyExtractor(item)} className="card-virtual">
            {renderItem(item, idx)}
          </div>
        ))}
      </div>
      {visibleCount < items.length && (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center py-8 text-xs font-medium text-slate-400"
        >
          Showing {visible.length} of {items.length} channels — scroll to load more…
        </div>
      )}
    </div>
  );
}
