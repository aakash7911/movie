import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';
import Details from './pages/Details';
import Explore from './pages/Explore';
import Collection from './pages/Collection';
import Genres from './pages/Genres';
import Watch from './pages/Watch';
import NotFound from './pages/NotFound';

export default function App() {
  const location = useLocation();
  const isWatch = location.pathname.startsWith('/watch/');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (isWatch) {
    return (
      <MotionConfig reducedMotion="user">
        <Routes location={location}>
          <Route path="/watch/:id" element={<Watch />} />
        </Routes>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <Navbar />
      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          className="min-h-screen"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/movie/:id" element={<Details type="movie" />} />
            <Route path="/tv/:id" element={<Details type="tv" />} />
            <Route path="/watch/:id" element={<Watch />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/collection/:key" element={<Collection />} />
            <Route path="/genres" element={<Genres />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </motion.main>
      </AnimatePresence>
      <Footer />
    </MotionConfig>
  );
}
