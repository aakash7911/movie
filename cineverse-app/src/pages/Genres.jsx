import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../api';
import { useAsync } from '../hooks/useAsync';
import SmartImage from '../components/SmartImage';
import { ErrorState } from '../components/States';

function Tile({ category, cover, count, index }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
    >
      <Link
        to={`/explore?genre=${category.id}`}
        className="group relative block aspect-video overflow-hidden rounded-xl bg-surface ring-1 ring-white/10"
      >
        {cover && (
          <SmartImage
            src={cover}
            alt={category.name}
            eager
            className="transition duration-500 group-hover:scale-110"
          />
        )}
        <span className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[1px] transition group-hover:bg-black/40">
          <span className="font-display text-xl font-bold tracking-tight text-white drop-shadow-md md:text-2xl">
            {category.name}
          </span>
          {count > 0 && (
            <span className="mt-1 rounded-full bg-white/15 px-3 py-0.5 text-xs font-medium text-zinc-100">
              {count} titles
            </span>
          )}
        </span>
      </Link>
    </motion.div>
  );
}

export default function Genres() {
  const { data: tiles, loading, error, retry } = useAsync(async () => {
    const categories = await api.genres();
    const usedCovers = new Set();
    const result = [];

    for (const cat of categories) {
      const res = await api.discover({ genre: cat.id, page: 1 });
      const candidates = res?.results || [];
      const pick =
        candidates.find((m) => m.poster && !usedCovers.has(m.poster)) ||
        candidates.find((m) => m.poster);
      if (pick?.poster) usedCovers.add(pick.poster);
      result.push({
        category: cat,
        cover: pick?.poster || '',
        count: res?.totalResults || 0,
      });
    }
    return result;
  }, []);

  return (
    <div className="px-4 pt-24 md:px-12">
      <h1 className="font-display text-4xl font-bold">Categories</h1>
      <p className="mt-2 text-sm text-muted">Browse movies &amp; web series by language or year.</p>
      {error && <ErrorState error={error} onRetry={retry} />}
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {loading &&
          Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="shimmer aspect-video rounded-xl" />
          ))}
        {tiles?.map((t, i) => (
          <Tile
            key={t.category.id}
            category={t.category}
            cover={t.cover}
            count={t.count}
            index={i}
          />
        ))}
      </div>
    </div>
  );
}
