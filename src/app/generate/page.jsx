import Chat from "@/app/components/chat/Chat";

export default function GeneratePage() {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-8 text-center sm:py-12">
      <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight mb-2 sm:mb-3">
        Create Your Vibe
      </h1>
      <p className="text-sm sm:text-base text-gray-600 mb-6 sm:mb-8">
        Describe your mood, aesthetic, or outfit idea to start a conversation with your Vibe Stylist.
      </p>
      <Chat />
    </div>
  );
}