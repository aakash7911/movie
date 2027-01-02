import { art } from './art';

const RAW = `The Last Meridian|2026|8.4|Sci-Fi,Adventure|A navigator sails past the edge of charted space.|en|138
Crimson Harbor|2025|7.9|Thriller,Crime|A dockside detective follows a debt that refuses to die.|en|121
Verdant|2026|8.1|Fantasy,Adventure|The forest remembers everyone who ever crossed it.|en|129
Paper Lanterns|2024|7.6|Drama,Romance|Two strangers trade letters across one festival night.|ja|112
Dust and Echo|2023|7.2|Western,Drama|An old singer rides back to the town that forgot her.|es|117
Northbound|2026|7.8|Drama,Adventure|A family drives toward the last winter road.|en|104
Neon Tide|2025|8.0|Sci-Fi,Action|A flooded city's couriers uncover a buried signal.|ko|126
Glass Orchard|2022|8.7|Mystery,Drama|Every tree in the orchard holds a confession.|fr|133
Ember Protocol|2026|6.9|Action,Thriller|One engineer, one reactor and nine hours.|en|115
The Quiet Comet|2024|8.3|Animation,Family|A small comet looks for somewhere to belong.|en|96
Salt Kingdom|2027|7.4|Fantasy,Action|An exiled heir returns across a dead sea.|hi|144
Midnight Cartography|2027|7.7|Mystery,Thriller|A mapmaker finds a street that appears only at night.|en|118
Hollow Sun|2021|8.9|Sci-Fi,Drama|The crew must decide who wakes to see the new star.|en|151
Monsoon Letters|2025|8.2|Romance,Drama|A postman in a coastal town delivers a forty-year-old letter.|hi|127
Iron Lullaby|2023|6.8|Horror,Thriller|The factory sings when the night shift ends.|de|101
Skyward Bound|2027|7.5|Animation,Adventure|A girl builds an airship from her grandfather's sketches.|en|99`;

const TV_RAW = `Signal House|Mystery
The Ninth Ward|Crime
Orbit Diaries|Sci-Fi
Kindling|Drama
Low Country|Thriller
Foxglove Lane|Fantasy
Second Shift|Comedy
Tidewatch|Adventure`;

const finish = (item) => ({
  ...item,
  genreIds: item.genres,
  poster: art(item),
  backdrop: art(item, true),
});

const movies = RAW.split('\n').map((line, i) => {
  const [title, year, rating, genres, overview, language, runtime] = line.split('|');
  return finish({
    id: i + 1, type: 'movie', title, year, rating: +rating, genres: genres.split(','),
    overview, language, runtime: +runtime, popularity: (i * 37 + 41) % 100,
    date: `${year}-${String((i % 12) + 1).padStart(2, '0')}-14`,
  });
});

const shows = TV_RAW.split('\n').map((line, i) => {
  const [title, genre] = line.split('|');
  const year = String(2022 + (i % 5));
  return finish({
    id: 101 + i, type: 'tv', title, year, rating: +(7.2 + ((i * 7) % 16) / 10).toFixed(1),
    genres: [...new Set([genre, 'Drama'])], language: 'en', runtime: 52,
    popularity: (i * 29 + 60) % 100, date: `${year}-03-01`,
    overview: `A series about the people, secrets and long nights behind ${title}.`,
  });
});

const PEOPLE = ['Noor Haddad|Director', 'Mara Ellison|Iris', 'Devan Rao|Kiran', 'Tomas Vidal|The Captain', 'Yuna Park|Sol', 'Idris Cole|Fenn', 'Lena Hart|June']
  .map((p, i) => {
    const [name, role] = p.split('|');
    return { id: i, name, role, photo: null };
  });

const SORTS = {
  popularity: (a, b) => b.popularity - a.popularity,
  rating: (a, b) => b.rating - a.rating,
  date: (a, b) => b.date.localeCompare(a.date),
};

const pool = (type) => (type === 'tv' ? shows : movies);
const paged = (items, page = 1, size = 10) =>
  new Promise((resolve) => setTimeout(() => resolve({
    results: items.slice((page - 1) * size, page * size),
    totalPages: Math.ceil(items.length / size),
  }), 300));

const LISTS = {
  trending: () => [...movies].sort(SORTS.popularity),
  popular: () => [...movies].sort((a, b) => b.popularity * b.rating - a.popularity * a.rating),
  now: () => movies.filter((m) => m.year === '2025' || m.year === '2026'),
  top: () => [...movies].sort(SORTS.rating),
  upcoming: () => movies.filter((m) => m.year === '2027'),
  tv: () => shows,
};

export const mock = {
  list: (key, page) => paged(LISTS[key](), page),

  genres: async (type) =>
    [...new Set(pool(type).flatMap((m) => m.genres))].sort().map((name) => ({ id: name, name })),

  discover: ({ type = 'movie', genre, year, language, rating, sort = 'popularity', page }) =>
    paged(
      pool(type)
        .filter((m) => (!genre || m.genres.includes(genre)) && (!year || m.year === String(year))
          && (!language || m.language === language) && m.rating >= (rating || 0))
        .sort(SORTS[sort]),
      page,
    ),

  search: ({ type = 'movie', query, year, page }) =>
    paged(
      pool(type).filter((m) => m.title.toLowerCase().includes(query.toLowerCase()) && (!year || m.year === String(year))),
      page,
    ),

  async details(type, id) {
    const item = pool(type).find((m) => m.id === Number(id));
    if (!item) throw new Error('Title not found');
    const similar = pool(type).filter((m) => m !== item && m.genres.some((g) => item.genres.includes(g)));
    return {
      ...item,
      tagline: 'Some journeys only run one way.',
      trailerKey: null,
      people: PEOPLE,
      similar,
      recommended: pool(type).filter((m) => m !== item && !similar.includes(m)).sort(SORTS.rating),
    };
  },
};
