const KEY = import.meta.env.VITE_TMDB_API_KEY;
const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';

export const hasKey = Boolean(KEY);
const cache = new Map();

async function get(path, params = {}) {
  const url = new URL(BASE + path);
  Object.entries({ api_key: KEY, ...params }).forEach(([k, v]) => {
    if (v !== '' && v != null) url.searchParams.set(k, v);
  });
  const key = url.toString();
  if (!cache.has(key)) {
    const request = fetch(key).then((res) => {
      if (!res.ok) throw new Error(`Movie service returned ${res.status}`);
      return res.json();
    });
    request.catch(() => cache.delete(key));
    cache.set(key, request);
  }
  return cache.get(key);
}

const image = (path, size) => (path ? IMG + size + path : null);

let genreCache;
async function genreNames() {
  genreCache ??= Promise.all([get('/genre/movie/list'), get('/genre/tv/list')]).then(
    ([m, t]) => new Map([...m.genres, ...t.genres].map((g) => [g.id, g.name])),
  );
  genreCache.catch(() => { genreCache = undefined; });
  return genreCache;
}

function normalize(raw, type, names) {
  const date = raw.release_date || raw.first_air_date || '';
  return {
    id: raw.id,
    type,
    title: raw.title || raw.name,
    overview: raw.overview,
    date,
    year: date.slice(0, 4),
    rating: raw.vote_average || 0,
    popularity: raw.popularity,
    language: raw.original_language,
    genreIds: raw.genre_ids || raw.genres?.map((g) => g.id) || [],
    genres: raw.genres?.map((g) => g.name) || (raw.genre_ids || []).map((id) => names.get(id)).filter(Boolean),
    poster: image(raw.poster_path, 'w342'),
    backdrop: image(raw.backdrop_path, 'w1280'),
  };
}

async function page(path, type, params) {
  const [data, names] = await Promise.all([get(path, params), genreNames()]);
  return {
    results: data.results.map((r) => normalize(r, type, names)),
    totalPages: Math.min(data.total_pages, 500),
  };
}

const LIST_PATHS = {
  trending: ['/trending/movie/week', 'movie'],
  popular: ['/movie/popular', 'movie'],
  now: ['/movie/now_playing', 'movie'],
  top: ['/movie/top_rated', 'movie'],
  upcoming: ['/movie/upcoming', 'movie'],
  tv: ['/tv/popular', 'tv'],
};

export const tmdb = {
  list(key, pageNo = 1) {
    const [path, type] = LIST_PATHS[key];
    return page(path, type, { page: pageNo });
  },

  async genres(type) {
    return (await get(`/genre/${type}/list`)).genres;
  },

  discover({ type = 'movie', genre, year, language, rating, sort = 'popularity', page: pageNo = 1 }) {
    const dateField = type === 'movie' ? 'primary_release_date' : 'first_air_date';
    const sortBy = { popularity: 'popularity.desc', rating: 'vote_average.desc', date: `${dateField}.desc` }[sort];
    return page(`/discover/${type}`, type, {
      page: pageNo,
      with_genres: genre,
      [type === 'movie' ? 'primary_release_year' : 'first_air_date_year']: year,
      with_original_language: language,
      'vote_average.gte': rating || '',
      'vote_count.gte': sort === 'rating' ? 200 : '',
      [`${dateField}.lte`]: sort === 'date' ? new Date().toISOString().slice(0, 10) : '',
      sort_by: sortBy,
    });
  },

  search({ type = 'movie', query, year, page: pageNo = 1 }) {
    return page(`/search/${type}`, type, {
      query,
      page: pageNo,
      [type === 'movie' ? 'primary_release_year' : 'first_air_date_year']: year,
    });
  },

  async details(type, id) {
    const [d, names] = await Promise.all([
      get(`/${type}/${id}`, { append_to_response: 'credits,videos,similar,recommendations' }),
      genreNames(),
    ]);
    const videos = d.videos.results.filter((v) => v.site === 'YouTube');
    const trailer = videos.find((v) => v.type === 'Trailer') || videos[0];
    const crew = (d.created_by?.length ? d.created_by.map((c) => ({ ...c, job: 'Creator' })) : d.credits.crew.filter((c) => c.job === 'Director'));
    const person = (p, role) => ({ id: `${p.id}-${role}`, name: p.name, role, photo: image(p.profile_path, 'w185') });
    return {
      ...normalize(d, type, names),
      tagline: d.tagline,
      runtime: d.runtime || d.episode_run_time?.[0] || null,
      trailerKey: trailer?.key || null,
      people: [...crew.map((c) => person(c, c.job)), ...d.credits.cast.slice(0, 15).map((c) => person(c, c.character))],
      similar: d.similar.results.map((r) => normalize(r, type, names)),
      recommended: d.recommendations.results.map((r) => normalize(r, type, names)),
    };
  },
};
