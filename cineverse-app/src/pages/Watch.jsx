import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Hls from 'hls.js';
import {
  ArrowLeft,
  ExternalLink,
  Loader2,
  Maximize,
  Minimize,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Volume2,
  VolumeX,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { api, API_BASE, LANGUAGES } from '../api';
import { useAsync } from '../hooks/useAsync';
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

const PROGRESS_KEY = 'cineverse_progress_v1';
function loadProgress(id) {
  try {
    const map = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    return Number(map[id] || 0);
  } catch {
    return 0;
  }
}
function saveProgress(id, seconds) {
  try {
    const map = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    if (seconds > 10) map[id] = Math.floor(seconds);
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export default function Watch() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const playerBoxRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  const { data: item, loading, error, retry } = useAsync(() => api.details('movie', id), [id]);
  const versions = item?.versions || [];

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [status, setStatus] = useState('loading'); // loading | playing | embed | error
  const [message, setMessage] = useState('Loading video…');
  const [embedUrl, setEmbedUrl] = useState('');
  const [fallbackLink, setFallbackLink] = useState('');
  const [qualities, setQualities] = useState([]);
  const [currentQuality, setCurrentQuality] = useState(-1); // -1 = Auto
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [theater, setTheater] = useState(false);
  const [sideQuery, setSideQuery] = useState('');
  const [sideTab, setSideTab] = useState('related');

  // Set initial variant when navigating from Details language buttons
  useEffect(() => {
    const idx = location.state?.variantIndex;
    setSelectedIdx(typeof idx === 'number' && idx >= 0 ? idx : 0);
  }, [id, location.state?.variantIndex]);

  const activeVariant = versions[selectedIdx] || null;

  // Sidebar catalog list (live search + category filter)
  const sidebarData = useAsync(
    () =>
      sideQuery.trim()
        ? api.search({ query: sideQuery.trim(), page: 1 })
        : sideTab === 'related'
          ? Promise.resolve({ results: [...(item?.similar || []), ...(item?.recommended || [])] })
          : sideTab === 'all'
            ? api.discover({ page: 1 })
            : sideTab === 'series'
              ? api.list('series', 1)
              : api.discover({ genre: sideTab, page: 1 }),
    [sideQuery, sideTab, item?.id],
  );

  const sidebarItems = useMemo(() => {
    const list = sidebarData.data?.results || [];
    const seen = new Set();
    return list.filter((m) => {
      if (!m || seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, [sidebarData.data]);

  const stopPlayback = () => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    setEmbedUrl('');
    setFallbackLink('');
    setQualities([]);
    setCurrentQuality(-1);
  };

  // Track fullscreen state (standard + Safari webkit)
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  // Keyboard shortcuts (Space/K, Left/Right, F, M)
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const v = videoRef.current;
      if (!v) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      } else if (e.key === 'ArrowRight') {
        v.currentTime = Math.min(v.duration || 0, v.currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        v.currentTime = Math.max(0, v.currentTime - 10);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        v.muted = !v.muted;
        setMuted(v.muted);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Playback loader
  useEffect(() => {
    if (!item) return undefined;
    let cancelled = false;

    const attachStream = (url, forceHls = false) => {
      const video = videoRef.current;
      if (!video || cancelled) return;

      const resumeAt = loadProgress(item.id);

      const onReady = () => {
        if (cancelled) return;
        setStatus('playing');
        if (resumeAt > 10 && video.duration && resumeAt < video.duration - 30) {
          video.currentTime = resumeAt;
        }
        video.playbackRate = speed;
        video.play().catch(() => {});
      };

      if (Hls.isSupported() && (forceHls || url.includes('.m3u8'))) {
        let netRetries = 0;
        let mediaRetries = 0;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          fragLoadingMaxRetry: 4,
          manifestLoadingMaxRetry: 3,
          levelLoadingMaxRetry: 3,
          fragLoadingTimeOut: 25000,
        });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
          if (cancelled) return;
          const lvls = (data?.levels || [])
            .map((l, idx) => ({ idx, label: l.height ? `${l.height}p` : `L${idx + 1}`, height: l.height || 0 }))
            .sort((a, b) => b.height - a.height);
          setQualities(lvls);
          setCurrentQuality(-1);
          onReady();
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (cancelled || !data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries < 2) {
            netRetries++;
            hls.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 2) {
            mediaRetries++;
            hls.recoverMediaError();
            return;
          }
          setStatus('error');
          setMessage('Unable to play this video right now. Please try another language option.');
        });
      } else {
        video.src = url;
        video.oncanplay = onReady;
        video.onerror = () => {
          if (cancelled) return;
          setStatus('error');
          setMessage('Unable to play this video right now. Please try another language option.');
        };
      }
    };

    const start = async () => {
      stopPlayback();
      if (!activeVariant) {
        setStatus('error');
        setMessage('Video not available right now.');
        return;
      }

      setStatus('loading');
      setMessage(`Loading ${activeVariant.language || 'video'}…`);

      try {
        if (activeVariant.source === 'terabox' && activeVariant.shareUrl) {
          setFallbackLink(activeVariant.shareUrl);
          const res = await fetch(`${API_BASE}/get-terabox?url=${encodeURIComponent(activeVariant.shareUrl)}`);
          const data = await res.json();
          if (cancelled) return;
          if (!res.ok || data.error) throw new Error('Unable to load video');
          const rawUrl = data.m3u8Url || data.directUrl || data.dlink;
          if (!rawUrl) throw new Error('Unable to load video');
          const ref = data.referer || 'https://dm.1024tera.com';
          const proxied = `${API_BASE}/tb-proxy?url=${encodeURIComponent(rawUrl)}&ref=${encodeURIComponent(ref)}`;
          attachStream(proxied, rawUrl.includes('.m3u8') || data.playerType === 'hls');
          return;
        }

        if (activeVariant.embedUrl || activeVariant.source === 'vcdnlare' || activeVariant.source === 'embed') {
          const fallbackUrl = activeVariant.embedUrl || `https://ww7.vcdnlare.com/v/${activeVariant.id}`;
          const isVcdn = activeVariant.source === 'vcdnlare' || fallbackUrl.includes('vcdnlare');
          setFallbackLink(fallbackUrl);

          if (isVcdn && activeVariant.id) {
            try {
              const res = await fetch(`${API_BASE}/vcdn-embed?id=${encodeURIComponent(activeVariant.id)}`);
              const data = await res.json();
              if (!cancelled && res.ok && data.ok && data.url) {
                const proxied = `${API_BASE}/proxy?url=${encodeURIComponent(data.url)}&ref=${encodeURIComponent('https://ww7.vcdnlare.com/')}`;
                attachStream(proxied, true);
                return;
              }
            } catch {
              // Fall back to embed
            }
          }

          if (cancelled) return;
          setEmbedUrl(fallbackUrl);
          setStatus('embed');
          return;
        }

        const res = await fetch(`${API_BASE}/get-video?id=${encodeURIComponent(activeVariant.id)}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || data.error) throw new Error('Unable to load video');
        const rawUrl = data.securedLink || data.streamUrl || data.url || data.hlsUrl || data.m3u8;
        if (!rawUrl) throw new Error('Unable to load video');
        const playableUrl = `${API_BASE}/proxy?url=${encodeURIComponent(rawUrl)}`;
        attachStream(playableUrl, true);
      } catch {
        if (cancelled) return;
        setStatus('error');
        setMessage('Unable to play this video right now. Please try another language option.');
      }
    };

    start();
    return () => {
      cancelled = true;
      stopPlayback();
    };
  }, [item?.id, selectedIdx]);

  const toggleFullscreen = async () => {
    const video = videoRef.current;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      } else if (status === 'embed' && playerBoxRef.current) {
        if (playerBoxRef.current.requestFullscreen) await playerBoxRef.current.requestFullscreen();
        else if (playerBoxRef.current.webkitRequestFullscreen) await playerBoxRef.current.webkitRequestFullscreen();
      } else if (video) {
        if (video.requestFullscreen) await video.requestFullscreen();
        else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
        else if (video.webkitRequestFullscreen) await video.webkitRequestFullscreen();
      }
    } catch {
      // Ignore user-cancelled fullscreen requests
    }
  };

  const togglePiP = async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      // Ignore
    }
  };

  const seekBy = (delta) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + delta));
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const onChangeQuality = (lvl) => {
    const n = Number(lvl);
    setCurrentQuality(n);
    if (hlsRef.current) hlsRef.current.currentLevel = n;
  };

  const onChangeSpeed = (val) => {
    const s = Number(val);
    setSpeed(s);
    if (videoRef.current) videoRef.current.playbackRate = s;
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-base text-white">
        <Loader2 size={36} className="animate-spin text-accent" />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-base pt-24 text-white">
        <ErrorState error={error || new Error('Title not found')} onRetry={retry} />
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-base text-white">
      {/* Compact Watch Header */}
      <header className="z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-base/95 px-3 backdrop-blur md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <ArrowLeft size={18} />
          </button>
          <Link to="/" className="flex shrink-0 items-center gap-1.5 font-display text-lg font-bold tracking-tight">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent">
              <Play size={12} fill="currentColor" />
            </span>
            <span className="hidden sm:inline">
              Cine<span className="text-accent">Verse</span>
            </span>
          </Link>
          <span className="hidden h-5 w-px bg-white/15 md:inline-block" />
          <span className="truncate text-sm font-medium text-zinc-300 md:inline">
            {item.title}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setTheater((t) => !t)}
          title={theater ? 'Show up next' : 'Theater mode'}
          className="hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20 lg:inline-flex"
        >
          {theater ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
          {theater ? 'Show List' : 'Theater Mode'}
        </button>
      </header>

      {/* Fixed Main Layout (YouTube-style: video fixed on top on phone & left on desktop; ONLY bottom/side list scrolls) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* MOBILE: single fixed video pinned above scrollable content; DESKTOP: full left column */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-base lg:overflow-y-auto">
          {/* Video Box (ALWAYS pinned on mobile & desktop, NEVER scrolls away) */}
          <div
            ref={playerBoxRef}
            className="relative aspect-video w-full shrink-0 bg-black lg:max-h-[calc(100dvh-14.5rem)]"
          >
            <video
              ref={videoRef}
              controls
              playsInline
              onTimeUpdate={(e) => saveProgress(item.id, e.currentTarget.currentTime)}
              onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
              className={`h-full w-full ${status === 'embed' ? 'hidden' : 'block'}`}
            />
            {status === 'embed' && embedUrl && (
              <iframe
                src={embedUrl}
                title={item.title}
                className="h-full w-full border-0"
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
              />
            )}
            {(status === 'loading' || status === 'error') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center">
                {status === 'loading' && <Loader2 size={36} className="animate-spin text-accent" />}
                <p className="max-w-md text-sm text-zinc-200">{message}</p>
                {status === 'error' && fallbackLink && (
                  <a
                    href={fallbackLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white hover:bg-red-600"
                  >
                    <ExternalLink size={15} />
                    Open Player
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Info & Control Bar + Mobile Scrollable Bottom Wrapper */}
          <div className="min-h-0 flex-1 overflow-y-auto lg:overflow-visible">
            <div className="flex flex-col gap-3.5 border-b border-white/10 p-4 md:gap-4 md:px-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-white md:text-2xl">
                  {item.title}
                </h1>
                <p className="mt-1 text-xs text-muted md:text-sm">
                  {[
                    item.year,
                    item.type === 'tv' ? 'Web Series' : 'Movie',
                    item.languages?.map((l) => LANGUAGES[l] || l).join(', '),
                    item.quality,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              {/* Action Controls next to Title (horizontally scrollable on small phones, clean wrap on desktop) */}
              <div className="no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:gap-2 sm:overflow-visible sm:pb-0">
                {/* Language switcher */}
                {versions.length > 0 && (
                  <select
                    aria-label="Language"
                    value={selectedIdx}
                    onChange={(e) => setSelectedIdx(Number(e.target.value))}
                    className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold uppercase text-white outline-none hover:bg-red-600"
                  >
                    {versions.map((v, idx) => (
                      <option key={idx} value={idx} className="bg-surface text-white">
                        {getOptionLabel(versions, idx)}
                      </option>
                    ))}
                  </select>
                )}

                {qualities.length > 0 && status === 'playing' && (
                  <select
                    aria-label="Quality"
                    value={currentQuality}
                    onChange={(e) => onChangeQuality(e.target.value)}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white outline-none hover:bg-white/20"
                  >
                    <option value={-1} className="bg-surface">Auto</option>
                    {qualities.map((q) => (
                      <option key={q.idx} value={q.idx} className="bg-surface">
                        {q.label}
                      </option>
                    ))}
                  </select>
                )}

                {status === 'playing' && (
                  <select
                    aria-label="Speed"
                    value={speed}
                    onChange={(e) => onChangeSpeed(e.target.value)}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white outline-none hover:bg-white/20"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                      <option key={s} value={s} className="bg-surface">
                        {s}×
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => seekBy(-10)}
                  title="Rewind 10s"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-xs font-medium hover:bg-white/20"
                >
                  <RotateCcw size={14} /> 10s
                </button>
                <button
                  type="button"
                  onClick={() => seekBy(10)}
                  title="Forward 10s"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-xs font-medium hover:bg-white/20"
                >
                  10s <RotateCw size={14} />
                </button>

                <button
                  type="button"
                  onClick={toggleMute}
                  title={muted ? 'Unmute (M)' : 'Mute (M)'}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>

                <button
                  type="button"
                  onClick={togglePiP}
                  title="Picture in Picture"
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <PictureInPicture2 size={15} />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title="Fullscreen (F)"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/25"
                >
                  {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
                  {isFullscreen ? 'Exit' : 'Fullscreen'}
                </button>
              </div>
            </div>

            {/* Quick Language Chips */}
            {versions.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {versions.map((v, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold uppercase transition ${
                      idx === selectedIdx
                        ? 'bg-accent text-white'
                        : 'bg-white/10 text-zinc-200 hover:bg-white/20'
                    }`}
                  >
                    {getOptionLabel(versions, idx)}
                  </button>
                ))}
              </div>
            )}

            <p className="max-w-3xl text-sm leading-relaxed text-zinc-300">{item.overview}</p>
            </div>

            {/* Mobile-only Up Next list right inside the bottom scroll pane so video stays 100% locked above */}
            <div className="bg-surface/40 lg:hidden">
              <div className="sticky top-0 z-20 space-y-2.5 border-b border-white/10 bg-base/95 p-3 backdrop-blur">
                <label className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2 ring-1 ring-white/10 focus-within:ring-accent">
                  <Search size={15} className="text-muted" />
                  <input
                    value={sideQuery}
                    onChange={(e) => setSideQuery(e.target.value)}
                    placeholder="Search another movie..."
                    aria-label="Search another movie"
                    className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-zinc-400"
                  />
                </label>
                {!sideQuery && (
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                    {[
                      ['related', 'Related'],
                      ['all', 'All'],
                      ['hindi', 'Hindi'],
                      ['telugu', 'Telugu'],
                      ['tamil', 'Tamil'],
                      ['series', 'Series'],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSideTab(key)}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                          sideTab === key
                            ? 'bg-white text-black'
                            : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2 p-3 pb-8">
                {sidebarData.loading && (
                  <div className="py-8 text-center text-xs text-muted">Loading…</div>
                )}
                {!sidebarData.loading && sidebarItems.length === 0 && (
                  <div className="py-8 text-center text-xs text-muted">No matching titles found.</div>
                )}
                {sidebarItems.map((m) => {
                  const isActive = m.id === item.id;
                  return (
                    <Link
                      key={m.id}
                      to={`/watch/${m.id}`}
                      className={`group flex gap-3 rounded-xl p-2 transition ${
                        isActive ? 'bg-accent/20 ring-1 ring-accent' : 'hover:bg-white/10'
                      }`}
                    >
                      <div className="relative aspect-[16/10] w-28 shrink-0 overflow-hidden rounded-lg bg-surface sm:w-32">
                        <SmartImage src={m.backdrop || m.poster} alt={m.title} className="transition duration-300 group-hover:scale-105" />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-center">
                        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-red-400">
                          {m.title}
                        </h3>
                        <p className="mt-1 truncate text-xs text-muted">
                          {[m.year, m.languages?.slice(0, 2).map((l) => LANGUAGES[l] || l).join(', ')].filter(Boolean).join(' · ')}
                        </p>
                        {m.quality && (
                          <span className="mt-1 w-fit rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-200">
                            {m.quality}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT: Desktop Scrollable YouTube-style Up Next & Search Sidebar */}
        {!theater && (
          <aside className="hidden w-full shrink-0 flex-col border-l border-white/10 bg-surface/40 lg:flex lg:w-[370px] xl:w-[410px] lg:overflow-hidden">
            {/* Sticky Sidebar Search & Category Tabs */}
            <div className="shrink-0 space-y-2.5 border-b border-white/10 p-3">
              <label className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2 ring-1 ring-white/10 focus-within:ring-accent">
                <Search size={15} className="text-muted" />
                <input
                  value={sideQuery}
                  onChange={(e) => setSideQuery(e.target.value)}
                  placeholder="Search another movie..."
                  aria-label="Search another movie"
                  className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-zinc-400"
                />
              </label>

              {!sideQuery && (
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                  {[
                    ['related', 'Related'],
                    ['all', 'All'],
                    ['hindi', 'Hindi'],
                    ['telugu', 'Telugu'],
                    ['tamil', 'Tamil'],
                    ['series', 'Series'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSideTab(key)}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                        sideTab === key
                          ? 'bg-white text-black'
                          : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Independently Scrolling Movie List */}
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {sidebarData.loading && (
                <div className="py-8 text-center text-xs text-muted">Loading…</div>
              )}
              {!sidebarData.loading && sidebarItems.length === 0 && (
                <div className="py-8 text-center text-xs text-muted">No matching titles found.</div>
              )}
              {sidebarItems.map((m) => {
                const isActive = m.id === item.id;
                return (
                  <Link
                    key={m.id}
                    to={`/watch/${m.id}`}
                    className={`group flex gap-3 rounded-xl p-2 transition ${
                      isActive ? 'bg-accent/20 ring-1 ring-accent' : 'hover:bg-white/10'
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-28 shrink-0 overflow-hidden rounded-lg bg-surface sm:w-32">
                      <SmartImage
                        src={m.backdrop || m.poster}
                        alt={m.title}
                        className="transition duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-center">
                      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-red-400">
                        {m.title}
                      </h3>
                      <p className="mt-1 truncate text-xs text-muted">
                        {[
                          m.year,
                          m.languages
                            ?.slice(0, 2)
                            .map((l) => LANGUAGES[l] || l)
                            .join(', '),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {m.quality && (
                        <span className="mt-1 w-fit rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-200">
                          {m.quality}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
