export const API_BASE =
  typeof window !== 'undefined' && window.location.origin.startsWith('http')
    ? window.location.origin
    : 'https://movie-xkaz.onrender.com';

const PAGE_SIZE = 24;

export const CATEGORIES = [
  { id: 'hindi', name: 'Hindi' },
  { id: 'telugu', name: 'Telugu' },
  { id: 'tamil', name: 'Tamil' },
  { id: 'malayalam', name: 'Malayalam' },
  { id: 'kannada', name: 'Kannada' },
  { id: 'english', name: 'English' },
  { id: 'terabox', name: 'TeraBox' },
  { id: 'hls', name: 'HLS Direct' },
  { id: 'embed', name: 'Vcdnlare HD' },
  { id: 'series', name: 'Web Series' },
  { id: '2026', name: '2026 Latest' },
  { id: '2025', name: '2025 Movies' },
];

const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.name]));

const LANG_LABEL = {
  hindi: 'Hindi',
  telugu: 'Telugu',
  tamil: 'Tamil',
  malayalam: 'Malayalam',
  kannada: 'Kannada',
  english: 'English',
  hi: 'Hindi',
  te: 'Telugu',
  ta: 'Tamil',
  ml: 'Malayalam',
  kn: 'Kannada',
  en: 'English',
};

function makeId(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) >>> 0;
  }
  const slug = str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${slug || 'title'}-${hash.toString(36)}`;
}

function normalizeThumb(thumb) {
  if (!thumb) return '';
  if (/^https?:\/\//i.test(thumb)) return thumb;
  const clean = thumb.startsWith('/') ? thumb : `/${thumb}`;
  // Preserve directory slashes while encoding special characters like '?'
  const encoded = clean
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `${API_BASE}${encoded}`;
}

const HERO_BANNERS = {
  'ramayana (2026)': '/banners/ramayana.jpg',
  'kantara: a legend chapter 1 (2025)': '/banners/kantara.jpg',
  'the raja saab (2026)': '/banners/rajasaab.jpg',
  'jailer 2 (2026)': '/banners/jailer2.jpg',
  'sardar 2 (2026)': '/banners/sardar2.jpg',
};

const CACHE_STORAGE_KEY = 'cineverse_catalog_v2';
const CACHE_STORAGE_TTL = 1000 * 60 * 30; // 30 minutes

function getBannerForTitle(rawTitle) {
  const key = rawTitle.toLowerCase().trim();
  if (HERO_BANNERS[key]) return `${API_BASE}${HERO_BANNERS[key]}`;
  return '';
}

function getSourceTag(variant) {
  if (!variant) return 'HLS';
  if (variant.source === 'terabox') return 'TERABOX';
  if (variant.source === 'vcdnlare' || variant.source === 'embed' || variant.embedUrl) {
    return variant.source === 'vcdnlare' ? 'HD HLS' : 'EMBED';
  }
  return 'HLS';
}

function parseEntry(rawTitle, rawVersions, index) {
  const versions = (Array.isArray(rawVersions) ? rawVersions : []).map((v) => ({
    ...v,
    language: (v.language || 'unknown').toLowerCase(),
    source: v.source || (v.embedUrl ? 'embed' : 'streamvin'),
    thumbnailUrl: normalizeThumb(v.thumbnail),
    sourceTag: getSourceTag(v),
  }));

  const yearMatch = rawTitle.match(/\((\d{4})\)/) || rawTitle.match(/\b(20[0-2]\d|19[7-9]\d)\b/);
  const year = yearMatch ? yearMatch[1] : '';
  const date = year ? `${year}-01-01` : '1900-01-01';
  const isSeries = /\b(season\s*\d+|s0?\d+|series|web\s*series|episode)\b/i.test(rawTitle);
  const type = isSeries ? 'tv' : 'movie';

  const cleanTitle = rawTitle.replace(/\s*\(\d{4}\)\s*$/, '').trim() || rawTitle;
  const primary = versions.find((v) => v.thumbnailUrl) || versions[0] || {};
  const poster = primary.thumbnailUrl || '';
  const customBanner = getBannerForTitle(rawTitle);
  const backdrop = customBanner || poster;

  const languages = [...new Set(versions.map((v) => v.language).filter((l) => l && l !== 'unknown'))];
  const hasTera = versions.some((v) => v.source === 'terabox');
  const hasStreamvin = versions.some((v) => v.source === 'streamvin');
  const hasVcdn = versions.some((v) => v.source === 'vcdnlare' || v.source === 'embed' || v.embedUrl);
  const quality = versions.find((v) => v.quality)?.quality || '';

  const genreIds = [];
  languages.forEach((l) => {
    if (CATEGORY_MAP[l] && !genreIds.includes(l)) genreIds.push(l);
  });
  if (hasTera) genreIds.push('terabox');
  if (hasStreamvin) genreIds.push('hls');
  if (hasVcdn) genreIds.push('embed');
  if (isSeries) genreIds.push('series');
  if (year === '2026') genreIds.push('2026');
  if (year === '2025') genreIds.push('2025');

  const genres = genreIds.map((g) => CATEGORY_MAP[g] || g);
  const sourceBadge = primary.sourceTag || (hasTera ? 'TERABOX' : hasVcdn ? 'HD HLS' : 'HLS');

  // Popularity heuristic: newer year + more language variants + poster available
  const yearScore = year ? Number(year) * 10 : 19000;
  const popularity = yearScore + versions.length * 15 + (poster ? 20 : 0) - index * 0.01;

  const langText = languages.map((l) => LANG_LABEL[l] || l).join(', ');
  const overview = [
    `${rawTitle}${isSeries ? ' — Web Series' : ''}.`,
    langText ? `Available in ${langText}.` : '',
    quality ? `Quality: ${quality}.` : '',
    hasTera && (hasStreamvin || hasVcdn)
      ? 'Multiple streaming servers available (HLS + TeraBox).'
      : hasTera
        ? 'Stream directly via TeraBox.'
        : 'Stream directly in HD inside CineVerse.',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    id: makeId(rawTitle),
    rawTitle,
    title: cleanTitle,
    type,
    year,
    date,
    poster,
    backdrop,
    hasCustomBanner: Boolean(customBanner),
    overview,
    genres,
    genreIds,
    languages,
    language: languages[0] || 'unknown',
    quality,
    sourceBadge,
    hasTera,
    hasStreamvin,
    hasVcdn,
    popularity,
    versions,
    tagline: [langText, quality, sourceBadge].filter(Boolean).join(' • '),
  };
}

let catalogPromise = null;
let catalogCache = null;

function buildCatalog(raw) {
  const items = Object.entries(raw).map(([title, versions], idx) => parseEntry(title, versions, idx));
  const byId = new Map(items.map((item) => [item.id, item]));
  return { items, byId };
}

async function fetchAndCacheCatalog() {
  const res = await fetch(`${API_BASE}/search`);
  if (!res.ok) throw new Error(`Backend HTTP ${res.status}`);
  const raw = await res.json();
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({ ts: Date.now(), raw }));
  } catch {
    // Ignore storage quota errors
  }
  const built = buildCatalog(raw);
  catalogCache = built;
  return built;
}

async function loadCatalog() {
  if (catalogCache) return catalogCache;
  if (!catalogPromise) {
    // Serve instantly from localStorage cache if fresh, and refresh in background
    try {
      const saved = localStorage.getItem(CACHE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.raw && Date.now() - parsed.ts < CACHE_STORAGE_TTL) {
          catalogCache = buildCatalog(parsed.raw);
          fetchAndCacheCatalog().catch(() => {});
          return catalogCache;
        }
      }
    } catch {
      // Ignore corrupt cache
    }

    catalogPromise = fetchAndCacheCatalog().catch((err) => {
      catalogPromise = null;
      throw err;
    });
  }
  return catalogPromise;
}

function paginate(list, page = 1) {
  const safePage = Math.max(1, Number(page) || 1);
  const start = (safePage - 1) * PAGE_SIZE;
  const results = list.slice(start, start + PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  return {
    page: safePage,
    totalPages,
    totalResults: list.length,
    results,
  };
}

function filterByCollection(items, collectionId) {
  switch (collectionId) {
    case 'latest':
      return [...items].filter((m) => m.year === '2026' || m.year === '2025').sort((a, b) => b.popularity - a.popularity);
    case 'hindi':
      return items.filter((m) => m.languages.includes('hindi')).sort((a, b) => b.popularity - a.popularity);
    case 'telugu':
      return items.filter((m) => m.languages.includes('telugu')).sort((a, b) => b.popularity - a.popularity);
    case 'tamil':
      return items.filter((m) => m.languages.includes('tamil')).sort((a, b) => b.popularity - a.popularity);
    case 'terabox':
      return items.filter((m) => m.hasTera).sort((a, b) => b.popularity - a.popularity);
    case 'series':
      return items.filter((m) => m.type === 'tv').sort((a, b) => b.popularity - a.popularity);
    case 'english':
      return items.filter((m) => m.languages.includes('english')).sort((a, b) => b.popularity - a.popularity);
    case 'south':
      return items.filter((m) => m.languages.includes('malayalam') || m.languages.includes('kannada')).sort((a, b) => b.popularity - a.popularity);
    default:
      return [...items].sort((a, b) => b.popularity - a.popularity);
  }
}

export const backend = {
  async list(collectionId, page = 1) {
    const { items } = await loadCatalog();
    const filtered = filterByCollection(items, collectionId);
    return paginate(filtered, page);
  },

  async genres() {
    return CATEGORIES;
  },

  async discover({ type = '', genre = '', year = '', language = '', source = '', sort = 'popularity', page = 1 } = {}) {
    const { items } = await loadCatalog();
    let list = items.filter((m) => {
      if (type && type !== 'all' && m.type !== type) return false;
      if (genre && !m.genreIds.includes(genre)) return false;
      if (year && m.year !== String(year)) return false;
      if (language && !m.languages.includes(language.toLowerCase())) return false;
      if (source === 'terabox' && !m.hasTera) return false;
      if (source === 'hls' && !m.hasStreamvin) return false;
      if (source === 'embed' && !m.hasVcdn) return false;
      return true;
    });

    if (sort === 'date') {
      list = [...list].sort((a, b) => b.date.localeCompare(a.date) || b.popularity - a.popularity);
    } else if (sort === 'title') {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list = [...list].sort((a, b) => b.popularity - a.popularity);
    }

    return paginate(list, page);
  },

  async search({ type = '', query = '', year = '', language = '', page = 1 } = {}) {
    const { items } = await loadCatalog();
    const q = (query || '').trim().toLowerCase();
    const list = items.filter((m) => {
      if (type && type !== 'all' && m.type !== type) return false;
      if (year && m.year !== String(year)) return false;
      if (language && !m.languages.includes(language.toLowerCase())) return false;
      if (q && !m.rawTitle.toLowerCase().includes(q) && !m.title.toLowerCase().includes(q)) return false;
      return true;
    });
    return paginate(list, page);
  },

  async details(_type, id) {
    const { items, byId } = await loadCatalog();
    const item = byId.get(id);
    if (!item) throw new Error('Title not found');

    const similar = items
      .filter(
        (m) =>
          m.id !== item.id &&
          m.type === item.type &&
          m.languages.some((l) => item.languages.includes(l)),
      )
      .slice(0, 14);

    const recommended = items
      .filter((m) => m.id !== item.id && m.year === item.year)
      .slice(0, 14);

    return {
      ...item,
      similar,
      recommended,
    };
  },

  async getAllYears() {
    const { items } = await loadCatalog();
    return [...new Set(items.map((m) => m.year).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
  },

  async getStats() {
    const { items } = await loadCatalog();
    return {
      total: items.length,
      movies: items.filter((m) => m.type === 'movie').length,
      series: items.filter((m) => m.type === 'tv').length,
      terabox: items.filter((m) => m.hasTera).length,
    };
  },
};
