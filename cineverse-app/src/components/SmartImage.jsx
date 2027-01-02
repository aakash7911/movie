import { useEffect, useState } from 'react';

const FALLBACK = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><rect width="200" height="300" fill="#141418"/><text x="100" y="155" fill="#A1A1AA" font-size="14" text-anchor="middle" font-family="sans-serif">No image</text></svg>',
);

/** Lazy image with a skeleton behind it so loaded posters are never covered. */
export default function SmartImage({ src, alt, className = '', eager }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  return (
    <>
      {!loaded && !failed && <span className="shimmer pointer-events-none absolute inset-0 z-0" />}
      <img
        src={failed || !src ? FALLBACK : src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`relative z-10 h-full w-full object-cover transition-opacity duration-300 ${loaded || failed ? 'opacity-100' : 'opacity-0'} ${className}`}
      />
    </>
  );
}
