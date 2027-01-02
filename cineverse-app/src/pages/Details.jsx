import { Link, useNavigate, useParams } from 'react-router-dom';
import { Play } from 'lucide-react';
import { api, LANGUAGES } from '../api';
import { useAsync } from '../hooks/useAsync';
import Button from '../components/Button';
import MovieRow from '../components/MovieRow';
import SmartImage from '../components/SmartImage';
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
  const navigate = useNavigate();
  const { data: item, loading, error, retry } = useAsync(() => api.details(type, id), [type, id]);

  if (loading) return <div className="shimmer h-[70vh]" />;
  if (error) {
    return (
      <div className="pt-24">
        <ErrorState error={error} onRetry={retry} />
      </div>
    );
  }

  const watch = (variantIndex = 0) => {
    navigate(`/watch/${item.id}`, { state: { variantIndex } });
  };

  return (
    <>
      <div className="relative h-[34vh] min-h-[220px] overflow-hidden bg-surface sm:h-[42vh] md:h-[48vh]">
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
      <div className="relative -mt-20 flex flex-col gap-5 px-4 sm:-mt-28 md:-mt-36 md:flex-row md:gap-8 md:px-12">
        <div className="relative aspect-[2/3] w-36 shrink-0 self-center overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-white/10 sm:w-44 md:w-72 md:self-start">
          <SmartImage src={item.poster} alt={`${item.title} poster`} eager />
        </div>
        <div className="min-w-0 max-w-2xl text-center md:pt-16 md:text-left">
          <div className="mb-3 flex flex-wrap justify-center gap-2 md:justify-start">
            {item.quality && (
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase">
                {item.quality}
              </span>
            )}
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase text-zinc-200">
              {item.type === 'tv' ? 'Web Series' : 'Movie'}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold sm:text-4xl md:text-5xl">{item.title}</h1>
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-muted sm:mt-4 sm:text-sm md:justify-start">
            {item.year && <span className="font-medium text-white">{item.year}</span>}
            {item.languages.length > 0 && (
              <span>{item.languages.map((l) => LANGUAGES[l] || l).join(', ')}</span>
            )}
            <span>
              {item.versions.length} option{item.versions.length === 1 ? '' : 's'} available
            </span>
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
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
          <p className="mt-4 text-sm leading-relaxed text-zinc-300 sm:mt-5 sm:text-base">{item.overview}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3 md:justify-start">
            <Button primary onClick={() => watch(0)}>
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
                    onClick={() => watch(idx)}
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
    </>
  );
}
