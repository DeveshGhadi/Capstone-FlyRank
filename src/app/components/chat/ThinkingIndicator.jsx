export default function ThinkingIndicator() {
  return (
    <div className="flex justify-start" role="status" aria-label="Thinking">
      <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-purple-400" />
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-purple-400 [animation-delay:150ms]" />
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-purple-400 [animation-delay:300ms]" />
      </div>
    </div>
  );
}