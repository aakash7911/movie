import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import MovieCard from './MovieCard';
import CardSkeleton from './Skeleton';
import { ErrorState } from './States';

export default function MovieRow({ title, items, loading, error, onRetry, viewAll }) {
  const track = useRef(null);
  const scroll = (direction) => track.current.scrollBy({ left: direction * track.current.clientWidth * 0.8, behavior: 'smooth' });
  if (!loading && !error && !items?.length) return null;

  return (
    <section className="mt-10">
      <div className="flex items-center justify-between gap-3 px-4 md:px-12">
        <h2 className="font-display text-xl font-semibold md:text-2xl">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
          {viewAll && <Link to={viewAll} className="text-sm text-muted hover:text-white">View All</Link>}
          {[-1, 1].map((d) => (
            <button key={d} type="button" onClick={() => scroll(d)} aria-label={`Scroll ${title} ${d < 0 ? 'left' : 'right'}`} className="hidden h-8 w-8 place-items-center rounded-full bg-white/5 hover:bg-white/15 sm:grid">
              {d < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
            </button>
          ))}
        </div>
      </div>
      {error ? <ErrorState error={error} onRetry={onRetry} /> : (
        <div ref={track} className="no-scrollbar mt-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 md:gap-5 md:scroll-px-12 md:px-12">
          {(loading ? Array.from({ length: 8 }) : items).map((item, i) => (
            <div key={item?.id ?? i} className="w-36 shrink-0 snap-start md:w-48">
              {item ? <MovieCard item={item} index={i} /> : <CardSkeleton />}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
