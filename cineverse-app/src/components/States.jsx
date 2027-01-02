import { Film, TriangleAlert } from 'lucide-react';
import Button from './Button';

function Message({ icon: Icon, title, text, action }) {
  return (
    <div className="px-4 py-16 text-center">
      <Icon size={40} className="mx-auto text-muted" aria-hidden="true" />
      <p className="mt-3 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const ErrorState = ({ error, onRetry }) => (
  <Message icon={TriangleAlert} title="Couldn't load this" text={error?.message || 'Check your connection and try again.'} action={onRetry && <Button onClick={onRetry}>Try again</Button>} />
);

export const EmptyState = ({ action }) => (
  <Message icon={Film} title="No titles match" text="Try a different search or loosen a filter." action={action} />
);
