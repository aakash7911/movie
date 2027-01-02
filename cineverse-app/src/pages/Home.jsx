import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, COLLECTIONS } from '../api';
import { useAsync } from '../hooks/useAsync';
import Hero from '../components/Hero';
import MovieRow from '../components/MovieRow';
import { ErrorState } from '../components/States';

function CollectionRow({ id }) {
  const { data, loading, error, retry } = useAsync(() => api.list(id), [id]);
  return (
    <MovieRow
      title={COLLECTIONS[id]}
      items={data?.results}
      loading={loading}
      error={error}
      onRetry={retry}
      viewAll={`/collection/${id}`}
    />
  );
}

function ByCategory() {
  const categories = useAsync(() => api.genres(), []);
  const [picked, setPicked] = useState(null);
  const category = picked ?? categories.data?.[0]?.id;
  const movies = useAsync(
    () => (category ? api.discover({ genre: category }) : Promise.resolve({ results: [] })),
    [category],
  );

  return (
    <>
      <div className="no-scrollbar mt-12 flex gap-2 overflow-x-auto px-4 md:px-12">
        {categories.data?.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setPicked(g.id)}
            aria-pressed={g.id === category}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              g.id === category
                ? 'bg-accent text-white'
                : 'bg-white/5 text-muted hover:bg-white/15 hover:text-white'
            }`}
          >
            {g.name}
          </button>
        ))}
      </div>
      <div className="-mt-6">
        <MovieRow
          title={`Browse: ${categories.data?.find((g) => g.id === category)?.name || 'Category'}`}
          items={movies.data?.results}
          loading={categories.loading || movies.loading}
          error={categories.error || movies.error}
          onRetry={categories.error ? categories.retry : movies.retry}
          viewAll={`/explore?genre=${category}`}
        />
      </div>
    </>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const featured = useAsync(() => api.list('latest'), []);

  return (
    <>
      {featured.loading && <div className="shimmer h-[500px] md:h-[72vh]" />}
      {featured.error && (
        <div className="pt-24">
          <ErrorState error={featured.error} onRetry={featured.retry} />
        </div>
      )}
      {featured.data && (
        <Hero
          items={featured.data.results.filter((m) => m.poster).slice(0, 5)}
          onPlay={(item) => navigate(`/watch/${item.id}`)}
        />
      )}
      <ByCategory />
      {Object.keys(COLLECTIONS).map((id) => (
        <CollectionRow key={id} id={id} />
      ))}
    </>
  );
}
