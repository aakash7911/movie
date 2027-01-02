import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import Button from './Button';

export default function Hero({ items, onPlay }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const item = items[index];
  const step = (d) => setIndex((i) => (i + d + items.length) % items.length);

  useEffect(() => {
    items.forEach((m) => {
      if (m.backdrop) {
        const img = new Image();
        img.src = m.backdrop;
      }
    });
  }, [items]);

  useEffect(() => {
    if (paused || reduceMotion) return undefined;
    const timer = setTimeout(() => step(1), 6000);
    return () => clearTimeout(timer);
  }, [index, paused, reduceMotion]);

  if (!item) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured titles"
      className="relative h-[400px] overflow-hidden bg-base sm:h-[480px] md:h-[72vh] md:max-h-[680px] md:min-h-[500px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <AnimatePresence initial={false}>
        <motion.img
          key={item.id}
          src={item.backdrop || item.poster}
          alt=""
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className={`absolute inset-0 h-full w-full ${
            item.hasCustomBanner
              ? 'object-cover object-top'
              : 'object-cover object-center blur-[2px] scale-105'
          }`}
          initial={{ opacity: 0.2, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
        />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-base via-base/65 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-base via-transparent to-black/35" />
      <motion.div
        key={item.id}
        className="absolute bottom-14 left-4 right-4 max-w-2xl sm:bottom-16 md:bottom-20 md:left-12"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.2 }}
      >
        <div className="mb-2 flex flex-wrap gap-2">
          {item.quality && (
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase backdrop-blur">
              {item.quality}
            </span>
          )}
          {item.type === 'tv' && (
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase backdrop-blur">
              Web Series
            </span>
          )}
        </div>
        <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl md:text-6xl">{item.title}</h1>
        <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs text-muted sm:mt-4 sm:gap-3 sm:text-sm">
          {item.year && <span className="font-medium text-white">{item.year}</span>}
          <span className="truncate">{item.genres.slice(0, 4).join(' · ')}</span>
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-zinc-300 sm:mt-3 sm:line-clamp-3 md:text-lg">{item.overview}</p>
        <div className="mt-4 flex flex-wrap gap-2.5 sm:mt-6 sm:gap-3">
          <Button primary onClick={() => onPlay(item)}>
            <Play size={18} fill="currentColor" />
            Watch Now
          </Button>
          <Button onClick={() => navigate(`/${item.type}/${item.id}`)}>
            <Info size={18} />
            View Details
          </Button>
        </div>
      </motion.div>
      <div className="absolute bottom-6 left-4 right-4 flex items-center justify-between md:left-12 md:right-12">
        <div className="flex gap-2">
          {items.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show ${m.title}`}
              aria-current={i === index}
              className={`h-1.5 rounded-full transition-all ${i === index ? 'w-10 bg-accent' : 'w-4 bg-white/30'}`}
            />
          ))}
        </div>
        <div className="flex gap-2">
          {[-1, 1].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => step(d)}
              aria-label={d < 0 ? 'Previous' : 'Next'}
              className="grid h-10 w-10 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/25"
            >
              {d < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
