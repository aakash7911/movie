import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, LANGUAGES } from '../api';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useInfinite } from '../hooks/useInfinite';
import Button from '../components/Button';
import MovieGrid from '../components/MovieGrid';

function Select({ label, value, onChange, options }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-full bg-surface px-4 py-2 text-sm text-white ring-1 ring-white/10"
    >
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const get = (key, fallback = '') => params.get(key) || fallback;
  const filters = {
    type: get('type', 'all'),
    genre: get('genre'),
    year: get('year'),
    language: get('language'),
    source: get('source'),
    sort: get('sort', 'popularity'),
  };
  const query = get('q');
  const debounced = useDebounce(query.trim());

  const set = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const genres = useAsync(() => api.genres(), []);
  const years = useAsync(() => api.getAllYears(), []);
  const feed = useInfinite(
    (page) =>
      debounced
        ? api.search({
            type: filters.type,
            query: debounced,
            year: filters.year,
            language: filters.language,
            page,
          })
        : api.discover({ ...filters, page }),
    JSON.stringify([filters, debounced]),
  );

  const refine = (items) =>
    !debounced
      ? items
      : items.filter(
          (m) =>
            (!filters.genre || m.genreIds.includes(filters.genre)) &&
            (!filters.source ||
              (filters.source === 'terabox' && m.hasTera) ||
              (filters.source === 'hls' && m.hasStreamvin) ||
              (filters.source === 'embed' && m.hasVcdn)),
        );

  const heading =
    filters.type === 'tv'
      ? 'Web Series & Seasons'
      : filters.type === 'movie'
        ? 'Movies'
        : 'Explore Library';

  return (
    <div className="px-4 pt-24 md:px-12">
      <h1 className="font-display text-3xl font-bold md:text-4xl">{heading}</h1>
      <label className="mt-5 flex items-center gap-3 rounded-full bg-surface px-5 py-3 ring-1 ring-white/10">
        <Search size={18} aria-hidden="true" className="text-muted" />
        <input
          value={query}
          onChange={(e) => set('q', e.target.value)}
          placeholder="Search movies, series, year..."
          aria-label="Search by title"
          className="w-full min-w-0 bg-transparent text-white outline-none"
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Select
          label="Type"
          value={filters.type}
          onChange={(v) => set('type', v)}
          options={[
            ['all', 'All Types'],
            ['movie', 'Movies'],
            ['tv', 'Web Series'],
          ]}
        />
        <Select
          label="Category"
          value={filters.genre}
          onChange={(v) => set('genre', v)}
          options={[['', 'All Categories'], ...(genres.data || []).map((g) => [g.id, g.name])]}
        />
        <Select
          label="Language"
          value={filters.language}
          onChange={(v) => set('language', v)}
          options={[['', 'All Languages'], ...Object.entries(LANGUAGES)]}
        />
        <Select
          label="Source"
          value={filters.source}
          onChange={(v) => set('source', v)}
          options={[
            ['', 'All Sources'],
            ['hls', 'HLS Direct (Streamvin)'],
            ['embed', 'HD HLS (Vcdnlare)'],
            ['terabox', 'TeraBox'],
          ]}
        />
        <Select
          label="Release year"
          value={filters.year}
          onChange={(v) => set('year', v)}
          options={[['', 'Any Year'], ...(years.data || []).map((y) => [y, y])]}
        />
        <Select
          label="Sort by"
          value={filters.sort}
          onChange={(v) => set('sort', v)}
          options={[
            ['popularity', 'Latest & Popular'],
            ['date', 'Newest Year'],
            ['title', 'A–Z Title'],
          ]}
        />
      </div>
      <MovieGrid
        feed={feed}
        filter={refine}
        emptyAction={<Button onClick={() => setParams({})}>Clear filters</Button>}
      />
    </div>
  );
}
