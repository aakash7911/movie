import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Play } from 'lucide-react';
import SmartImage from './SmartImage';

export default function MovieCard({ item, index = 0 }) {
  const badgeColor =
    item.sourceBadge === 'TERABOX'
      ? 'bg-sky-600/90'
      : item.sourceBadge === 'HD HLS'
        ? 'bg-emerald-600/90'
        : 'bg-accent/90';

  return (
    <motion.article
      className="group min-w-0"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: (index % 10) * 0.04 }}
    >
      <Link to={`/${item.type}/${item.id}`} className="block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface ring-1 ring-white/5 transition group-hover:ring-accent/60">
          <SmartImage
            src={item.poster}
            alt={`${item.title} poster`}
            className="transition duration-500 group-hover:scale-110"
          />
          <span className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur ${badgeColor}`}>
            {item.sourceBadge}
          </span>
          {item.quality && (
            <span className="absolute right-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-200 backdrop-blur">
              {item.quality}
            </span>
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
            <span className="inline-flex translate-y-3 items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white transition group-hover:translate-y-0">
              <Play size={12} fill="currentColor" />
              Watch Now
            </span>
          </span>
        </div>
        <h3 className="mt-2 truncate text-sm font-semibold">{item.title}</h3>
        <p className="truncate text-xs text-muted">
          {[item.year, item.languages?.slice(0, 2).map((l) => l.charAt(0).toUpperCase() + l.slice(1)).join(', ')]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </Link>
    </motion.article>
  );
}
