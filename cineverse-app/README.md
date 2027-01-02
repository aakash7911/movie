# CineVerse

Movie and TV discovery site built with React, React Router, Tailwind CSS, Framer Motion and Lucide.

## Run it

Needs Node.js 18 or newer.

    npm install
    npm run dev

Open the address the terminal prints. Without an API key the site uses fictional sample data.

## Use real movies

1. Create a free account at themoviedb.org and request an API key (Settings > API).
2. Copy `.env.example` to `.env` and paste the v3 key after `VITE_TMDB_API_KEY=`.
3. Restart `npm run dev`.

The key is included in the browser bundle, so anyone visiting a deployed site can read it.
For a public launch, send requests through a small server proxy.

## Deploy

    npm run build

Upload the `dist` folder. Set the host to serve `index.html` for unknown paths,
otherwise refreshing a page such as `/movie/1` returns a 404.

## Layout

    src/api          TMDB client, sample data, shared API functions
    src/components   Navbar, Hero, MovieRow, MovieCard, modal and states
    src/hooks        Data loading, debouncing, infinite scroll
    src/pages        Home, Details, Explore, Collection, Genres

## Search filters with TMDB

TMDB's search endpoint cannot filter by genre, rating or language, or sort.
While you are typing a search, those are applied to each page of results as it loads.
