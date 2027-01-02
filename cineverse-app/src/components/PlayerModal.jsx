import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import Hls from 'hls.js';
import { ExternalLink, Loader2, X } from 'lucide-react';
import { API_BASE } from '../api';

function getOptionLabel(versions, idx) {
  const v = versions[idx];
  const base = v?.language || 'Default';
  const dupCount = versions.filter((x) => x.language === base).length;
  if (dupCount <= 1) return base;
  const occ = versions.slice(0, idx + 1).filter((x) => x.language === base).length;
  return `${base} ${occ}`;
}

export default function PlayerModal({ item, initialVariant = null, onClose }) {
  const closeButton = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  const versions = item?.versions || [];
  const [selectedIdx, setSelectedIdx] = useState(() => {
    if (!initialVariant) return 0;
    const found = versions.indexOf(initialVariant);
    return found >= 0 ? found : 0;
  });
  const [status, setStatus] = useState('loading'); // loading | playing | embed | error
  const [message, setMessage] = useState('Loading video…');
  const [embedUrl, setEmbedUrl] = useState('');
  const [fallbackLink, setFallbackLink] = useState('');

  const activeVariant = versions[selectedIdx] || null;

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
  };

  useEffect(() => {
    const previous = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose();
    closeButton.current?.focus();
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      stopPlayback();
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const attachStream = (url, forceHls = false) => {
      const video = videoRef.current;
      if (!video || cancelled) return;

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
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
          setStatus('playing');
          video.play().catch(() => {});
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
          setMessage('Unable to play this video right now. Please try another option.');
        });
      } else {
        video.src = url;
        video.oncanplay = () => {
          if (cancelled) return;
          setStatus('playing');
          video.play().catch(() => {});
        };
        video.onerror = () => {
          if (cancelled) return;
          setStatus('error');
          setMessage('Unable to play this video right now. Please try another option.');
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
              // Fall back to embedded frame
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
        setMessage('Unable to play this video right now. Please try another option.');
      }
    };

    start();
    return () => {
      cancelled = true;
    };
  }, [selectedIdx, item?.id]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${item.title} player`}
      className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-3 backdrop-blur md:p-6"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="w-full max-w-5xl overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-white/10"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-display text-base font-semibold md:text-lg">{item.title}</p>
            {activeVariant && (
              <p className="text-xs uppercase tracking-wide text-muted">
                {getOptionLabel(versions, selectedIdx)}
                {activeVariant.quality ? ` · ${activeVariant.quality}` : ''}
              </p>
            )}
          </div>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <X size={18} />
          </button>
        </div>

        <div className="relative aspect-video bg-black">
          <video
            ref={videoRef}
            controls
            playsInline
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
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center">
              {status === 'loading' && <Loader2 size={32} className="animate-spin text-accent" />}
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
          <div className="flex flex-wrap gap-2">
            {versions.map((v, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase transition ${
                  idx === selectedIdx
                    ? 'bg-accent text-white'
                    : 'bg-white/10 text-zinc-200 hover:bg-white/20'
                }`}
              >
                {getOptionLabel(versions, idx)}
              </button>
            ))}
          </div>
          {status === 'embed' && fallbackLink && (
            <a
              href={fallbackLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <ExternalLink size={13} />
              Open Player
            </a>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
