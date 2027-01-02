import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Play, Search, X } from 'lucide-react';

const LINKS = [
  ['Home', '/'],
  ['Movies', '/explore?type=movie'],
  ['Web Series', '/explore?type=tv'],
  ['Categories', '/genres'],
  ['TeraBox', '/collection/terabox'],
];

export default function Navbar() {
  const [solid, setSolid] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const input = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const current =
    location.pathname +
    (location.pathname === '/explore' && params.get('type') ? `?type=${params.get('type')}` : '');

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { if (searchOpen) input.current?.focus(); }, [searchOpen]);
  useEffect(() => { setMenuOpen(false); }, [location]);

  const onSearch = (value) => {
    const onExplore = location.pathname === '/explore';
    const next = new URLSearchParams(onExplore ? params : '');
    if (value) next.set('q', value); else next.delete('q');
    navigate(`/explore?${next}`, { replace: onExplore });
  };

  const links = LINKS.map(([label, to]) => (
    <Link
      key={to}
      to={to}
      className={`py-1 text-sm transition ${current === to ? 'font-semibold text-white' : 'text-muted hover:text-white'}`}
    >
      {label}
    </Link>
  ));

  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${solid || menuOpen ? 'bg-base/95 backdrop-blur' : 'bg-gradient-to-b from-black/75 to-transparent'}`}>
      <div className="flex h-16 items-center gap-6 px-4 md:px-12">
        <Link to="/" className="flex items-center gap-1.5 font-display text-xl font-bold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent"><Play size={13} fill="currentColor" /></span>
          <span>Cine<span className="text-accent">Verse</span></span>
        </Link>
        <nav className="hidden gap-6 md:flex">{links}</nav>
        <div className="ml-auto flex items-center gap-1">
          <AnimatePresence>
            {searchOpen && (
              <motion.input
                ref={input}
                type="search"
                aria-label="Search movies"
                placeholder="Search movies..."
                value={params.get('q') || ''}
                onChange={(e) => onSearch(e.target.value)}
                className="rounded-full bg-white/10 px-4 py-1.5 text-sm outline-none ring-1 ring-white/15 focus:ring-accent"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 200, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
              />
            )}
          </AnimatePresence>
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Toggle search"
            aria-expanded={searchOpen}
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"
          >
            {searchOpen ? <X size={18} /> : <Search size={18} />}
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={menuOpen}
            className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10 md:hidden"
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {menuOpen && <nav className="flex flex-col gap-2 border-t border-white/10 px-4 py-3 md:hidden">{links}</nav>}
    </header>
  );
}
