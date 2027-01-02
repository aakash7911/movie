import { useParams } from 'react-router-dom';
import { api, COLLECTIONS } from '../api';
import { useInfinite } from '../hooks/useInfinite';
import MovieGrid from '../components/MovieGrid';
import NotFound from './NotFound';

function List({ id }) {
  const feed = useInfinite((page) => api.list(id, page), id);
  return (
    <div className="px-4 pt-24 md:px-12">
      <h1 className="font-display text-3xl font-bold md:text-4xl">{COLLECTIONS[id]}</h1>
      <MovieGrid feed={feed} />
    </div>
  );
}

export default function Collection() {
  const { key } = useParams();
  return Object.hasOwn(COLLECTIONS, key) ? <List key={key} id={key} /> : <NotFound />;
}
