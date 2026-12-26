export default function Loading() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Loading</span>
      <div className="h-10 w-2/3 animate-pulse rounded-md bg-border" />
      <div className="h-40 animate-pulse rounded-lg bg-border" />
      <div className="h-64 animate-pulse rounded-lg bg-border" />
    </div>
  );
}
