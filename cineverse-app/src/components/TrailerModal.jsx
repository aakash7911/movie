import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { api } from '../api';
import { useAsync } from '../hooks/useAsync';

export default function TrailerModal({ item, onClose }) {
  const closeButton = useRef(null);
  const { data, loading, error } = useAsync(() => api.details(item.type, item.id), [item.type, item.id]);

  useEffect(() => {
    const previous = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose();
    closeButton.current.focus();
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus();
    };
  }, []);

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={`${item.title} trailer`} className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="w-full max-w-4xl overflow-hidden rounded-2xl bg-surface" onClick={(e) => e.stopPropagation()} initial={{ scale: 0.92 }} animate={{ scale: 1 }}>
        <div className="grid aspect-video place-items-center bg-black text-sm text-muted">
          {data?.trailerKey ? (
            <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${data.trailerKey}?autoplay=1`} title={`${item.title} trailer`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          ) : (
            <p className="px-6 text-center">{loading ? 'Loading trailer…' : error ? "Couldn't load the trailer." : 'No trailer is available for this title.'}</p>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 p-4">
          <p className="font-semibold">{item.title}</p>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10"><X size={18} /></button>
        </div>
      </motion.div>
    </motion.div>
  );
}
