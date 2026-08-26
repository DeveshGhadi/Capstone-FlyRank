import Chat from "@/app/components/chat/Chat";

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

      <Chat />


    </div>
  );
}
