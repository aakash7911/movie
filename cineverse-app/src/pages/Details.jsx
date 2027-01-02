import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Play } from 'lucide-react';
import { api, LANGUAGES } from '../api';
import { useAsync } from '../hooks/useAsync';
import Button from '../components/Button';
import MovieRow from '../components/MovieRow';
import SmartImage from '../components/SmartImage';
import PlayerModal from '../components/PlayerModal';
import { ErrorState } from '../components/States';

function getOptionLabel(versions, idx) {
  const v = versions[idx];
  const base = v?.language || 'Default';
  const dupCount = versions.filter((x) => x.language === base).length;
  if (dupCount <= 1) return base;
  const occ = versions.slice(0, idx + 1).filter((x) => x.language === base).length;
  return `${base} ${occ}`;
}

export default function Details({ type }) {
  const { id } = useParams();
  const { data: item, loading, error, retry } = useAsync(() => api.details(type, id), [type, id]);
  const [playVariant, setPlayVariant] = useState(null);
  const [showPlayer, setShowPlayer] = useState(false);

  if (loading) return <div className="shimmer h-[70vh]" />;
  if (error) {
    return (
      <div className="pt-24">
        <ErrorState error={error} onRetry={retry} />
      </div>
    );
  }

  const openPlay = (variant = null) => {
    setPlayVariant(variant);
    setShowPlayer(true);
  };

  return (
    <>
      <div className="relative h-[48vh] min-h-[320px] overflow-hidden bg-surface">
        {item.backdrop && (
          <img
            src={item.backdrop}
            alt=""
            loading="eager"
            decoding="async"
            className={`h-full w-full object-cover ${item.hasCustomBanner ? 'object-top' : 'object-center scale-110 blur-xl opacity-50'}`}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-base via-base/45 to-black/30" />
      </div>
      <div className="relative -mt-36 flex flex-col gap-8 px-4 md:flex-row md:px-12">
        <div className="relative aspect-[2/3] w-44 shrink-0 self-start overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-white/10 md:w-72">
          <SmartImage src={item.poster} alt={`${item.title} poster`} eager />
        </div>
        <div className="min-w-0 max-w-2xl md:pt-16">
          <div className="mb-3 flex flex-wrap gap-2">
            {item.quality && (
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase">
                {item.quality}
              </span>
            )}
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase text-zinc-200">
              {item.type === 'tv' ? 'Web Series' : 'Movie'}
            </span>
          </div>
          <h1 className="font-display text-4xl font-bold md:text-5xl">{item.title}</h1>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            {item.year && <span className="font-medium text-white">{item.year}</span>}
            {item.languages.length > 0 && (
              <span>{item.languages.map((l) => LANGUAGES[l] || l).join(', ')}</span>
            )}
            <span>{item.versions.length} option{item.versions.length === 1 ? '' : 's'} available</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {item.genres.map((name, i) => (
              <Link
                key={name}
                to={`/explore?genre=${item.genreIds[i]}`}
                className="rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
              >
                {name}
              </Link>
            ))}
          </div>
          <p className="mt-5 leading-relaxed text-zinc-300">{item.overview}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button primary onClick={() => openPlay(item.versions[0] || null)}>
              <Play size={18} fill="currentColor" />
              Watch Now
            </Button>
          </div>
          {item.versions.length > 1 && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                Available Languages
              </p>
              <div className="flex flex-wrap gap-2">
                {item.versions.map((v, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => openPlay(v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold uppercase text-white transition hover:bg-accent"
                  >
                    <Play size={12} fill="currentColor" />
                    {getOptionLabel(item.versions, idx)}
                    {v.quality ? ` · ${v.quality}` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <MovieRow title="Similar Titles" items={item.similar} />
      <MovieRow title="More From This Year" items={item.recommended} />
      <AnimatePresence>
        {showPlayer && (
          <PlayerModal
            item={item}
            initialVariant={playVariant}
            onClose={() => setShowPlayer(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
