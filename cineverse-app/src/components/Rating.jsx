import { Star } from 'lucide-react';

export default function Rating({ value }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rating">
      <Star size={12} fill="currentColor" aria-hidden="true" />
      {value ? value.toFixed(1) : 'NR'}
    </span>
  );
}
