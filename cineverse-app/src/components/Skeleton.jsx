export default function CardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="shimmer aspect-[2/3] rounded-xl" />
      <div className="mt-2 h-3 w-3/4 rounded bg-surface" />
      <div className="mt-2 h-3 w-1/2 rounded bg-surface" />
    </div>
  );
}
