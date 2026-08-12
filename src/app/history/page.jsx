export default function HistoryPage() {
  return (
    <div className="py-8 sm:py-16 max-w-xl mx-auto px-4 text-center">
      <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight mb-2">
        Your Vibes
      </h1>
      <p className="text-sm sm:text-base text-gray-500 mb-6 sm:mb-8">
        No generated vibes yet.
      </p>

      <div className="p-4 sm:p-8 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
        <p className="text-xs sm:text-sm font-medium text-gray-600">
          Your generated AuraFit concepts will appear here.
        </p>
      </div>
    </div>
  );
}