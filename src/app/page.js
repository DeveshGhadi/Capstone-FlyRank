import Image from "next/image";

export default function HomePage() {
  return (
    <div className="flex flex-col items-center justify-center py-8 sm:py-16 px-4 text-center">
      {/* Brand & Main Headings */}
      <h1 className="text-base sm:text-xl font-bold text-purple-600 tracking-wide uppercase mb-2">
        AuraFit
      </h1>
      <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-3 sm:mb-4">
        Wear your vibe.
      </h2>
      <p className="text-sm sm:text-base md:text-lg text-gray-600 max-w-lg mb-6 sm:mb-8">
        Turn a mood, aesthetic, or feeling into visual inspiration.
      </p>

      {/* Prompt Search Input & Button Form */}
      <div className="w-full max-w-xl flex flex-col sm:flex-row items-center gap-2 sm:gap-3 mb-8 sm:mb-10">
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

      {/* Recent Vibes Section */}
      <div className="w-full max-w-xl text-left">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-400 block mb-3">
          Recent Vibes
        </span>
        <div className="flex flex-wrap gap-2">
          <span className="px-3 sm:px-4 py-1 sm:py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs sm:text-sm font-medium rounded-full cursor-pointer transition-colors">
            Cozy Fall
          </span>
          <span className="px-3 sm:px-4 py-1 sm:py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs sm:text-sm font-medium rounded-full cursor-pointer transition-colors">
            Dark Academia
          </span>
          <span className="px-3 sm:px-4 py-1 sm:py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs sm:text-sm font-medium rounded-full cursor-pointer transition-colors">
            Y2K
          </span>
        </div>
      </div>
    </div>
  );
}
