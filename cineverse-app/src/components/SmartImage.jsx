import { useEffect, useState } from 'react';

const FALLBACK = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#141418"/><text x="100" y="155" fill="#A1A1AA" font-size="14" text-anchor="middle" font-family="sans-serif">No image</text></svg>',
);

/** Instant, reliable image component with clean fallback. Never hides cached images or covers overlays. */
export default function SmartImage({ src, alt, className = '', eager }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <img
      src={failed || !src ? FALLBACK : src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
