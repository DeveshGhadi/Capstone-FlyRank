import Link from "next/link";
import { buildExploreProductsHref, vibeCategories } from "../../lib/exploreCategories";

export default function ExplorePage() {
  return (
    <div className="py-6 sm:py-10 max-w-5xl mx-auto px-4">
      <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight mb-2 sm:mb-3">
        Explore Vibes
      </h1>
      <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">
        Discover popular aesthetic categories and community trends.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {vibeCategories.map((vibe) => (
          <Link
            key={vibe.category}
            href={buildExploreProductsHref(vibe.category)}
            className="h-32 sm:h-40 rounded-xl border border-gray-200 bg-white p-4 sm:p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <span className="text-lg sm:text-xl font-bold text-gray-800 wrap-break-word">{vibe.label}</span>
            <span className="text-xs font-semibold text-purple-600 uppercase tracking-wider">Explore Collection →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}