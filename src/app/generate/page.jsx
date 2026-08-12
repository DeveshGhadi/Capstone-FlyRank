export default function GeneratePage() {
  return (
    <div className="flex flex-col items-center justify-center py-8 sm:py-12 px-4 max-w-3xl mx-auto text-center">
      {/* Title & Description */}
      <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight mb-2 sm:mb-3">
        Create Your Vibe
      </h1>
      <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">
        Type your aesthetic below to simulate the future AI generation pipeline.
      </p>

      {/* Input Form Placeholder */}
      <div className="w-full flex flex-col sm:flex-row items-center gap-2 sm:gap-3 mb-8 sm:mb-12">
        <input
          type="text"
          placeholder="Describe your vibe..."
          disabled
          className="w-full px-3 sm:px-4 py-2 sm:py-3 rounded-lg border border-gray-300 bg-gray-50 text-gray-500 text-sm sm:text-base cursor-not-allowed focus:outline-none"
        />
        <button
          disabled
          className="w-full sm:w-auto px-4 sm:px-6 py-2 sm:py-3 bg-purple-600 text-white font-medium text-sm sm:text-base rounded-lg opacity-70 cursor-not-allowed transition-all"
        >
          Generate
        </button>
      </div>

      {/* AI Concepts Showcase Section */}
      <div className="w-full text-left">
        <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-gray-400 mb-4">
          Your AI concepts will appear here.
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="h-36 sm:h-48 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-gray-400 font-medium text-sm">
            [ Concept 1 ]
          </div>
          <div className="h-36 sm:h-48 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-gray-400 font-medium text-sm">
            [ Concept 2 ]
          </div>
          <div className="h-36 sm:h-48 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-gray-400 font-medium text-sm">
            [ Concept 3 ]
          </div>
        </div>
      </div>
    </div>
  );
}