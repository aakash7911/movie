import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="px-4 pt-32 text-center">
      <h1 className="font-display text-3xl font-bold">Page not found</h1>
      <Link to="/" className="mt-4 inline-block text-muted underline hover:text-white">Back to Home</Link>
    </div>
  );
}
