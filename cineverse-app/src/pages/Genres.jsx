import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../api';
import { useAsync } from '../hooks/useAsync';
import SmartImage from '../components/SmartImage';
import { ErrorState } from '../components/States';

function Tile({ category, index }) {
  const { data } = useAsync(() => api.discover({ genre: category.id }), [category.id]);
  const count = data?.totalResults ?? 0;
  const cover = data?.results?.find((m) => m.poster)?.poster;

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
            alt=""
            className="transition duration-500 group-hover:scale-110"
          />
        )}
        <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 transition group-hover:bg-black/40">
          <span className="font-display text-xl font-semibold text-white">{category.name}</span>
          {count > 0 && <span className="mt-1 text-xs text-zinc-300">{count} titles</span>}
        </span>
      </Link>
    </motion.div>
  );
}

export default function Genres() {
  const { data, loading, error, retry } = useAsync(() => api.genres(), []);
  return (
    <div className="px-4 pt-24 md:px-12">
      <h1 className="font-display text-4xl font-bold">Categories</h1>
      <p className="mt-2 text-sm text-muted">Browse movies &amp; web series by language, server, or year.</p>
      {error && <ErrorState error={error} onRetry={retry} />}
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {loading &&
          Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="shimmer aspect-video rounded-xl" />
          ))}
        {data?.map((category, i) => (
          <Tile key={category.id} category={category} index={i} />
        ))}
      </div>
    </div>
  );
}
