require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { Readable } = require('stream');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use((req, res, next) => {
  const blocked = /^\/(\.env|\.git|server\.js|package(-lock)?\.json|movie_data\.backup\.json|tb_cache\.json|cf_profile|tb_profile|fix_embeds\.js|cineverse-app)/i;
  if (blocked.test(req.path)) return res.status(403).send('Forbidden');
  next();
});
const DIST_DIR = path.join(__dirname, 'dist');
app.use(cors());
app.use(express.json());
app.use('/assets', express.static(path.join(DIST_DIR, 'assets'), { maxAge: '30d', immutable: true }));
app.use(express.static(DIST_DIR, { maxAge: '5m' }));
app.use('/banners', express.static(path.join(__dirname, 'banners'), { maxAge: '7d' }));
app.use('/thumbnails', express.static(path.join(__dirname, 'thumbnails'), { maxAge: '7d' }));
app.use('/moviehunt/photos', express.static(path.join(__dirname, 'moviehunt', 'photos'), { maxAge: '7d' }));
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;
const BASE_SITE = 'https://www.5movierulz.equipment';
const MOVIE_DATA_FILE = path.join(__dirname, 'movie_data.json');
const TERABOX_DATA_FILE = path.join(__dirname, 'terabox_data.json');
const TERABOX_COOKIE = process.env.TERABOX_COOKIE || '';
const DEFAULT_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

// Persistent + in-memory cache (TeraBox RapidAPI links ke liye — 6 hours TTL)
const TB_CACHE_FILE = path.join(__dirname, 'tb_cache.json');
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const tbCache = new Map();
const tbInFlight = new Map();

function loadTbCache() {
  if (!fs.existsSync(TB_CACHE_FILE)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(TB_CACHE_FILE, 'utf8'));
    const now = Date.now();
    for (const [key, entry] of Object.entries(raw || {})) {
      if (entry && entry.data && typeof entry.expiresAt === 'number' && entry.expiresAt > now) {
        tbCache.set(key, entry);
      }
    }
    console.log(`♻️ Loaded ${tbCache.size} active TeraBox cache entries`);
  } catch (err) {
    console.warn('⚠️ tb_cache.json load failed, starting fresh:', err.message);
  }
}

function saveTbCache() {
  try {
    const now = Date.now();
    const obj = {};
    for (const [key, entry] of tbCache.entries()) {
      if (entry && entry.expiresAt > now) {
        obj[key] = entry;
      } else {
        tbCache.delete(key);
      }
    }
    fs.writeFileSync(TB_CACHE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.warn('⚠️ tb_cache.json save failed:', err.message);
  }
}

loadTbCache();

// Lazy Puppeteer instance (Sirf local machine par /search-and-play ya /auto-video call hone par khulega)
let browser = null;
let sharedPage = null;

function getCookieHeader() {
  if (!TERABOX_COOKIE) return '';
  return TERABOX_COOKIE.includes('=') ? TERABOX_COOKIE : `ndus=${TERABOX_COOKIE}`;
}

function getBaseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  return `${proto}://${req.get('host')}`;
}

function loadJsonFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

// ==========================================
// PART 1: STREAMVIN & MOVIERULZ HELPERS
// ==========================================
async function getBrowserPage() {
  let puppeteer;
  try {
    puppeteer = require('puppeteer');
  } catch {
    throw new Error('Puppeteer is server par installed nahi hai. Local machine par use karein ya /get-video /get-terabox use karein.');
  }

  const isAlive =
    browser &&
    (typeof browser.isConnected === 'function' ? browser.isConnected() : browser.connected);

  if (!isAlive) {
    browser = await puppeteer.launch({
      headless: process.env.HEADLESS === 'true' ? 'new' : false,
      userDataDir: path.join(__dirname, 'cf_profile'),
      ignoreDefaultArgs: ['--enable-automation'],
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled'
      ]
    });

    browser.on('disconnected', () => {
      browser = null;
      sharedPage = null;
    });
  }

  if (!sharedPage || sharedPage.isClosed()) {
    const pages = await browser.pages();
    sharedPage = pages.length > 0 ? pages[0] : await browser.newPage();
    await sharedPage.setUserAgent(DEFAULT_UA);
    await sharedPage.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });
  }

  return sharedPage;
}

async function fetchHtmlWithSession(url) {
  const page = await getBrowserPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });

  for (let i = 0; i < 30; i++) {
    const title = (await page.title()).toLowerCase();
    const bodyText = await page.evaluate(() => document.body?.innerText || '');

    const isCloudflare =
      title.includes('just a moment') ||
      bodyText.includes('Performing security verification') ||
      bodyText.includes('Checking your browser');

    if (!isCloudflare && bodyText.length > 100) break;

    if (i === 0) {
      console.log('⚠️ Cloudflare verification aaya hai — open Chrome window mein verify karo...');
    }
    await new Promise(r => setTimeout(r, 2000));
  }

  const html = await page.content();
  console.log('PAGE TITLE:', await page.title(), 'HTML LENGTH:', html.length);
  return html;
}

function extractVideoSources(html) {
  const streamvinMatch = html.match(/streamvin\.com\\?\/video\\?\/([a-f0-9]+)/i);
  if (streamvinMatch) {
    return { type: 'streamvin', id: streamvinMatch[1], embeds: [] };
  }

  const found = new Set();

  const locMatch = html.match(/var\s+locations\s*=\s*(\[[^\]]+\])/i);
  if (locMatch && locMatch[1]) {
    try {
      const urls = JSON.parse(locMatch[1]);
      for (const u of urls) {
        if (typeof u === 'string' && u.startsWith('http')) found.add(u);
      }
    } catch {
      const rawUrls = [...locMatch[1].matchAll(/["'](https?:[^"']+)["']/gi)];
      for (const m of rawUrls) found.add(m[1].replace(/\\\//g, '/'));
    }
  }

  const iframeMatches = [...html.matchAll(/<iframe[^>]+src=["'](https?:\/\/[^"']+)["']/gi)];
  for (const m of iframeMatches) {
    const url = m[1];
    if (!url.includes('google') && !url.includes('facebook') && !url.includes('ads')) {
      found.add(url);
    }
  }

  const hostPattern =
    /https?:\\?\/\\?\/(?:[\w-]+\.)?(?:vcdnlare|streamwish|dood|filemoon|mixdrop|voe|lulu|vidhide|streamtape|netu|uperbox)[^\s"'<>\\)]+/gi;
  const hostMatches = [...html.matchAll(hostPattern)];
  for (const m of hostMatches) found.add(m[0].replace(/\\\//g, '/'));

  const embeds = [...found];
  if (embeds.length > 0) return { type: 'embed', id: null, embeds };
  return { type: 'none', id: null, embeds: [] };
}

async function fetchStreamvinData(id) {
  const apiUrl = `https://streamvin.com/player/index.php?data=${id}&do=getVideo`;
  const videoRes = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent': DEFAULT_UA,
      Referer: `https://streamvin.com/video/${id}`,
      'X-Requested-With': 'XMLHttpRequest'
    },
    body: `hash=${id}&r=${BASE_SITE}/`
  });

  return await videoRes.json();
}

// ==========================================
// PART 2: TERABOX HELPERS (ZERO-PUPPETEER)
// ==========================================
function extractShortUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.searchParams.get('surl')) return u.searchParams.get('surl');
    const parts = u.pathname.split('/').filter(Boolean);
    const sIdx = parts.indexOf('s');
    if (sIdx !== -1 && parts[sIdx + 1]) return parts[sIdx + 1].replace(/^1/, '');
    return parts[parts.length - 1] || null;
  } catch {
    return null;
  }
}

function getTeraBaseDomain(urlStr) {
  try {
    const host = new URL(urlStr).hostname;
    if (host.includes('1024tera')) return 'https://dm.1024tera.com';
    if (host.includes('terabox')) return 'https://www.terabox.com';
    return `https://${host}`;
  } catch {
    return 'https://dm.1024tera.com';
  }
}

async function resolveTeraBoxDirect(shareUrl) {
  const apiUrl = process.env.TERABOX_API_URL;
  const apiKey = process.env.TERABOX_API_KEY;
  const apiHost = process.env.TERABOX_API_HOST;

  if (!apiUrl || !apiKey || !apiHost) {
    throw new Error('TERABOX_API_URL, TERABOX_API_KEY, ya TERABOX_API_HOST env missing hai');
  }

  const reqUrl = `${apiUrl}?url=${encodeURIComponent(shareUrl)}`;
  const res = await fetch(reqUrl, {
    headers: {
      'X-RapidAPI-Key': apiKey,
      'X-RapidAPI-Host': apiHost
    }
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`RapidAPI error (${res.status}): ${errText.slice(0, 150)}`);
  }

  const data = await res.json();
  const item = Array.isArray(data) ? data[0] : data;

  if (!item) {
    throw new Error('RapidAPI se empty response mila');
  }

  // Prefer HLS m3u8 (720p -> default -> 480p), fallback to stream_url / direct_link
  const m3u8Url =
    item.m3u8_urls?.['720p'] ||
    item.m3u8_url ||
    item.m3u8_urls?.['480p'] ||
    item.m3u8_urls?.['1080p'] ||
    null;

  const directUrl = m3u8Url || item.stream_url || item.direct_link || item.link;
  if (!directUrl) {
    throw new Error('RapidAPI response mein koi playable link nahi mila');
  }

  return {
    playerType: m3u8Url ? 'hls' : 'mp4',
    source: 'terabox',
    title: item.file_name || 'TeraBox Video',
    thumbnail: item.thumb || null,
    referer: 'https://dm.1024tera.com',
    directUrl,
    m3u8Urls: item.m3u8_urls || null,
    streamUrl: item.stream_url || null,
    dlink: item.direct_link || item.link || null
  };
}

// ==========================================
// SHARED STREAMING PROXY HELPER
// ==========================================
async function handleStreamProxy(req, res, { targetUrl, refOrigin, useTeraCookie = false, proxyPath = '/proxy' }) {
  if (!targetUrl) return res.status(400).send('URL missing');

  try {
    const cookieHeader = useTeraCookie ? getCookieHeader() : '';
    const headers = {
      'User-Agent': DEFAULT_UA,
      Referer: `${refOrigin}/`,
      Origin: refOrigin,
      ...(cookieHeader ? { Cookie: cookieHeader } : {})
    };
    if (req.headers.range) headers.Range = req.headers.range;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    res.on('close', () => {
      clearTimeout(timeoutId);
      if (!res.writableEnded) controller.abort();
    });

    const upstream = await fetch(targetUrl, { headers, signal: controller.signal });
    clearTimeout(timeoutId);
    if (!upstream.ok) {
      return res.status(upstream.status).send(`Upstream blocked: ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Access-Control-Allow-Origin', '*');

    const isM3u8 =
      targetUrl.includes('.m3u8') ||
      targetUrl.includes('master.txt') ||
      targetUrl.includes('share/streaming') ||
      contentType.includes('mpegurl');

    if (isM3u8) {
      const text = await upstream.text();
      if (text.trim().startsWith('#EXTM3U')) {
        const baseUrl = new URL(targetUrl);
        const selfBase = `${getBaseUrl(req)}${proxyPath}`;
        const refParam = `&ref=${encodeURIComponent(refOrigin)}`;

        const rewritten = text
          .split('\n')
          .map(line => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/g, (m, uri) => {
                const abs = new URL(uri, baseUrl).href;
                return `URI="${selfBase}?url=${encodeURIComponent(abs)}${refParam}"`;
              });
            }
            const abs = new URL(trimmed, baseUrl).href;
            return `${selfBase}?url=${encodeURIComponent(abs)}${refParam}`;
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        return res.send(rewritten);
      }

      res.setHeader('Content-Type', contentType);
      return res.send(text);
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    if (upstream.headers.get('content-range')) {
      res.setHeader('Content-Range', upstream.headers.get('content-range'));
    }
    if (upstream.headers.get('content-length')) {
      res.setHeader('Content-Length', upstream.headers.get('content-length'));
    }

    const nodeStream = Readable.fromWeb(upstream.body);

    // Client disconnect / seek hone par upstream stream ko cleanly band karo
    res.on('close', () => {
      if (!res.writableEnded && !nodeStream.destroyed) nodeStream.destroy();
    });

    // Unhandled error se server crash hone se bachao
    nodeStream.on('error', (streamErr) => {
      console.warn('⚠️ Stream interrupted:', streamErr.code || streamErr.message);
      if (!res.headersSent) {
        res.status(502).end('Stream error');
      } else {
        res.end();
      }
    });

    res.on('error', () => {
      if (!nodeStream.destroyed) nodeStream.destroy();
    });

    nodeStream.pipe(res);
  } catch (err) {
    console.error('PROXY 500:', err.name, err.message, err.cause?.code || '', targetUrl);
    if (!res.headersSent) {
      res.status(500).send(`${err.name}: ${err.message}${err.cause?.code ? ' (' + err.cause.code + ')' : ''}`);
    }
  }
}

// ==========================================
// ROUTES
// ==========================================

// Health check
app.get('/', (req, res) => {
  const distIndex = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(distIndex)) {
    return res.sendFile(distIndex);
  }
  res.sendFile(path.join(__dirname, 'movies.html'));
});

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, uptime: process.uptime() });
});

// 1. movie_data.json endpoint
app.get('/movies', (req, res) => {
  if (!fs.existsSync(MOVIE_DATA_FILE)) {
    return res.status(404).json({ error: 'movie_data.json nahi mili' });
  }
  res.json(loadJsonFile(MOVIE_DATA_FILE, {}));
});

// Fast in-memory + gzip cache for /search (auto-rebuilds when JSON files change)
let searchCache = { key: '', json: '', gzip: null, grouped: null };

function getCatalogCache() {
  let mStat = 0;
  let tStat = 0;
  try { mStat = fs.statSync(MOVIE_DATA_FILE).mtimeMs; } catch {}
  try { tStat = fs.statSync(TERABOX_DATA_FILE).mtimeMs; } catch {}
  const key = `${mStat}:${tStat}`;
  if (searchCache.key === key && searchCache.grouped) return searchCache;

  const grouped = {};
  const movieData = loadJsonFile(MOVIE_DATA_FILE, {});
  for (const [title, variants] of Object.entries(movieData)) {
    const list = Array.isArray(variants) ? variants : [];
    if (list.length > 0) {
      grouped[title] = list.map(v => ({
        ...v,
        source: v.source || (v.embedUrl ? 'embed' : 'streamvin')
      }));
    }
  }

  const teraboxData = loadJsonFile(TERABOX_DATA_FILE, []);
  if (Array.isArray(teraboxData)) {
    for (const item of teraboxData) {
      const title = (item.name || '').trim();
      if (!title) continue;
      if (!grouped[title]) grouped[title] = [];
      grouped[title].push({
        source: 'terabox',
        language: item.language || 'hindi',
        thumbnail: item.thumbnail || null,
        shareUrl: item.shareUrl,
        ...(item.quality ? { quality: item.quality } : {})
      });
    }
  }

  const json = JSON.stringify(grouped);
  const gzip = zlib.gzipSync(Buffer.from(json));
  searchCache = { key, json, gzip, grouped };
  return searchCache;
}

// 1b. Unified search endpoint (cached + gzipped for fast loading)
app.get('/search', (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const lang = (req.query.lang || '').trim().toLowerCase();
  const filterLang = lang && lang !== 'all' ? lang : '';

  const cache = getCatalogCache();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120');

  if (!q && !filterLang) {
    const acceptEnc = req.headers['accept-encoding'] || '';
    if (acceptEnc.includes('gzip') && cache.gzip) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      return res.send(cache.gzip);
    }
    return res.send(cache.json);
  }

  const grouped = {};
  for (const [title, list] of Object.entries(cache.grouped)) {
    if (q && !title.toLowerCase().includes(q)) continue;
    const matched = filterLang
      ? list.filter(v => (v.language || '').toLowerCase() === filterLang)
      : list;
    if (matched.length > 0) grouped[title] = matched;
  }

  res.json(grouped);
});

// 2. terabox_data.json endpoints
app.get('/terabox-list', (req, res) => {
  res.json(loadJsonFile(TERABOX_DATA_FILE, []));
});

app.get('/list', (req, res) => {
  res.json(loadJsonFile(TERABOX_DATA_FILE, []));
});

app.post('/add', (req, res) => {
  const { name, language = 'hindi', shareUrl, thumbnail = null } = req.body || {};
  if (!name || !shareUrl) {
    return res.status(400).json({ error: 'name aur shareUrl dono zaroori hain' });
  }

  const data = loadJsonFile(TERABOX_DATA_FILE, []);
  if (data.some(item => item.shareUrl === shareUrl)) {
    return res.json({ status: 'already_exists', total: data.length });
  }

  const entry = { source: 'terabox', name, language, thumbnail, shareUrl };
  data.push(entry);
  saveJsonFile(TERABOX_DATA_FILE, data);
  res.json({ status: 'saved', entry, total: data.length });
});

// 3. TeraBox resolve (RapidAPI + 6h persistent cache + in-flight deduplication)
app.get('/get-terabox', async (req, res) => {
  const shareUrl = (req.query.url || '').trim();
  if (!shareUrl) return res.status(400).json({ error: 'url query parameter missing (?url=...)' });

  const forceRefresh = req.query.refresh === '1';

  try {
    // 1. Check cache unless ?refresh=1
    if (!forceRefresh) {
      const cached = tbCache.get(shareUrl);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json({ ...cached.data, cached: true });
      }
    }

    // 2. Deduplicate concurrent requests for the same shareUrl
    let promise = tbInFlight.get(shareUrl);
    if (!promise) {
      promise = resolveTeraBoxDirect(shareUrl)
        .then((data) => {
          const entry = { data, expiresAt: Date.now() + CACHE_TTL_MS };
          tbCache.set(shareUrl, entry);
          saveTbCache();
          return data;
        })
        .finally(() => {
          tbInFlight.delete(shareUrl);
        });
      tbInFlight.set(shareUrl, promise);
    }

    const data = await promise;
    res.json({ ...data, cached: false });
  } catch (err) {
    console.error('❌ TERABOX ERROR:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 4. TeraBox proxy
app.get('/tb-proxy', (req, res) => {
  return handleStreamProxy(req, res, {
    targetUrl: req.query.url,
    refOrigin: req.query.ref || 'https://www.1024tera.com',
    useTeraCookie: true,
    proxyPath: '/tb-proxy'
  });
});

// 5. Streamvin direct API (Zero-Puppeteer)
app.get('/get-video', async (req, res) => {
  const id = (req.query.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Video ID missing' });

  try {
    const data = await fetchStreamvinData(id);
    res.json({ playerType: 'hls', source: 'streamvin', id, ...data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Streamvin / general HLS proxy
app.get('/proxy', async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) return res.status(400).send('URL missing');
  if (!/^https?:\/\//i.test(targetUrl)) return res.status(400).send('Invalid URL protocol');

  try {
    const isVcdn = targetUrl.includes('vcdnx.com') || targetUrl.includes('vcdnlare.com');
    const customRef = req.query.ref || (isVcdn ? 'https://ww7.vcdnlare.com/' : 'https://streamvin.com/');
    let refOrigin = 'https://streamvin.com';
    try { refOrigin = new URL(customRef).origin; } catch {}

    const headers = {
      'User-Agent': DEFAULT_UA,
      'Referer': `${refOrigin}/`,
      'Origin': refOrigin
    };
    if (req.headers.range) headers['Range'] = req.headers.range;

    const upstream = await fetch(targetUrl, { headers });
    if (!upstream.ok) {
      console.log(`❌ UPSTREAM [${upstream.status}]:`, targetUrl);
      return res.status(upstream.status).send(`Upstream error: ${upstream.status}`);
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Access-Control-Allow-Origin', '*');

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const isActuallyM3u8 = buffer.slice(0, 32).toString('utf8').trimStart().startsWith('#EXTM3U');

    if (isActuallyM3u8) {
      const text = buffer.toString('utf8');
      const baseUrl = new URL(targetUrl);
      const selfBase = `${getBaseUrl(req)}/proxy`;
      const refSuffix = req.query.ref ? `&ref=${encodeURIComponent(req.query.ref)}` : '';

      const rewritten = text
        .split('\n')
        .map(line => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/g, (m, uri) => {
              const abs = new URL(uri, baseUrl).href;
              return `URI="${selfBase}?url=${encodeURIComponent(abs)}${refSuffix}"`;
            });
          }
          const abs = new URL(trimmed, baseUrl).href;
          return `${selfBase}?url=${encodeURIComponent(abs)}${refSuffix}`;
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      return res.send(rewritten);
    }

    // Segments ko buffer karke bhejo (HTTP/2 Readable.fromWeb crash avoid karne ke liye)
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    if (upstream.headers.get('content-range')) {
      res.setHeader('Content-Range', upstream.headers.get('content-range'));
    }
    res.setHeader('Content-Length', buffer.length);
    return res.send(buffer);
  } catch (err) {
    console.error('❌ PROXY 500:', err.message, '| URL:', targetUrl);
    return res.status(500).send(`Proxy error: ${err.message}`);
  }
});

// 6b. Vcdnlare direct HLS extractor
app.get('/vcdn-embed', async (req, res) => {
  const id = (req.query.id || '').trim();
  if (!id) return res.status(400).json({ ok: false, error: 'Missing id parameter' });

  try {
    const pageUrl = `https://ww7.vcdnlare.com/v/${encodeURIComponent(id)}`;
    const upstream = await fetch(pageUrl, {
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: 'https://www.5movierulz.equipment/'
      }
    });
    if (!upstream.ok) {
      return res.status(upstream.status).json({ ok: false, error: `Upstream HTTP ${upstream.status}` });
    }
    const html = await upstream.text();
    const sourceMatch = html.match(/<source[^>]*src=["']([^"']+)["']/i);
    if (!sourceMatch || !sourceMatch[1]) {
      return res.status(404).json({ ok: false, error: 'Stream URL not found in vcdnlare HTML' });
    }
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';
    return res.json({ ok: true, url: sourceMatch[1], title });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 7. MovieRulz search & play (Local Puppeteer)
app.get('/search-and-play', async (req, res) => {
  const movieName = (req.query.name || '').trim();
  const language = (req.query.lang || '').trim().toLowerCase();
  if (!movieName) return res.status(400).json({ error: 'Movie name missing' });

  try {
    const searchUrl = `${BASE_SITE}/search_movies?s=${encodeURIComponent(movieName)}`;
    const searchHtml = await fetchHtmlWithSession(searchUrl);

    const firstWord = movieName.toLowerCase().split(/\s+/)[0];
    const linkMatches = [...searchHtml.matchAll(/href="(https?:\/\/[^"]*5movierulz[^"]*\/[^"#?]+)"/gi)];
    const uniqueLinks = [...new Set(linkMatches.map(m => m[1]))].filter(
      url =>
        !url.includes('/category/') &&
        !url.includes('/tag/') &&
        !url.includes('/page/') &&
        !url.includes('/genre/') &&
        !url.includes('/wp-') &&
        !url.includes('search_movies') &&
        url.toLowerCase().includes(firstWord)
    );

    if (uniqueLinks.length === 0) {
      return res.status(404).json({ error: 'Is naam ki koi movie nahi mili' });
    }

    let targetPage = uniqueLinks[0];
    if (language) {
      const langMatch = uniqueLinks.find(url => url.toLowerCase().includes(language));
      if (langMatch) targetPage = langMatch;
    }

    const pageHtml = await fetchHtmlWithSession(targetPage);
    const titleMatch = pageHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : movieName;

    const source = extractVideoSources(pageHtml);
    if (source.type === 'streamvin') {
      const data = await fetchStreamvinData(source.id);
      return res.json({ playerType: 'hls', source: 'streamvin', title, id: source.id, pageUrl: targetPage, ...data });
    }
    if (source.type === 'embed') {
      return res.json({
        playerType: 'embed',
        source: 'embed',
        title,
        pageUrl: targetPage,
        embedUrl: source.embeds[0],
        allEmbeds: source.embeds
      });
    }

    res.status(404).json({ error: 'Koi video player link nahi mila', title, pageUrl: targetPage });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Auto-video from any MovieRulz page URL (Local Puppeteer)
app.get('/auto-video', async (req, res) => {
  const pageUrl = (req.query.url || '').trim();
  if (!pageUrl) return res.status(400).json({ error: 'Page URL missing' });

  try {
    const html = await fetchHtmlWithSession(pageUrl);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : 'Unknown Title';

    const source = extractVideoSources(html);
    if (source.type === 'streamvin') {
      const data = await fetchStreamvinData(source.id);
      return res.json({ playerType: 'hls', source: 'streamvin', title, id: source.id, ...data });
    }
    if (source.type === 'embed') {
      return res.json({
        playerType: 'embed',
        source: 'embed',
        title,
        embedUrl: source.embeds[0],
        allEmbeds: source.embeds
      });
    }

    res.status(404).json({ error: 'Koi video source nahi mila', title });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SPA fallback for CineVerse client-side routes
app.get(['/movie/:id', '/tv/:id', '/watch/:id', '/explore', '/collection/:key', '/genres'], (req, res) => {
  const distIndex = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(distIndex)) {
    return res.sendFile(distIndex);
  }
  res.sendFile(path.join(__dirname, 'movies.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Unified Server running on port ${PORT}`);
});
