import { backend, API_BASE, CATEGORIES } from './backend';

export const api = backend;
export { API_BASE, CATEGORIES };

export const COLLECTIONS = {
  latest: 'Latest Releases (2025–2026)',
  hindi: 'Hindi Movies',
  telugu: 'Telugu Movies',
  tamil: 'Tamil Movies',
  featured: 'Featured Collection',
  series: 'Web Series & Seasons',
  english: 'Hollywood & English',
  south: 'Malayalam & Kannada',
};

export const LANGUAGES = {
  hindi: 'Hindi',
  telugu: 'Telugu',
  tamil: 'Tamil',
  malayalam: 'Malayalam',
  kannada: 'Kannada',
  english: 'English',
};
