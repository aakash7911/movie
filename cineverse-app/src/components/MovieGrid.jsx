import { useEffect, useRef } from 'react';
import MovieCard from './MovieCard';
import CardSkeleton from './Skeleton';
import Button from './Button';
import { EmptyState, ErrorState } from './States';

/** Responsive poster grid with infinite scrolling. Takes the result of useInfinite. */
export default function MovieGrid({ feed, filter = (items) => items, emptyAction }) {
  const { items, loading, error, hasMore, loadMore, retry } = feed;
  const sentinel = useRef(null);
  const visible = filter(items);

  useEffect(() => {
    // Only auto-load when something is on screen, so a strict filter can't request every page.
    if (!sentinel.current || loading || error || !visible.length) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadMore(), { rootMargin: '400px' });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [loading, error, loadMore, visible.length]);

  return (
    <>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-5 lg:grid-cols-5 xl:grid-cols-6">
        {visible.map((item, i) => <MovieCard key={item.id} item={item} index={i} />)}
        {loading && Array.from({ length: 12 }, (_, i) => <CardSkeleton key={i} />)}
      </div>
      {error && <ErrorState error={error} onRetry={retry} />}
      {!loading && !error && !visible.length && <EmptyState action={emptyAction} />}
      {!loading && !error && hasMore && (
        <div ref={sentinel} className="mt-8 text-center"><Button onClick={loadMore}>Load more</Button></div>
      )}
    </>
  );
}
