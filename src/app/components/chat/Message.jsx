export function getMessageText(message) {
  const text = (message.parts ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");

  return text || (typeof message.content === "string" ? message.content : "");
}

export default function Message({ message, isGenerating = false }) {
  const isUser = message.role === "user";
  const text = getMessageText(message);
  const displayText =
    text || (isUser || isGenerating ? "" : "No response was generated.");

  return (
    <div
      className={`flex min-w-0 ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        aria-label={isUser ? "You" : "AuraFit Vibe Stylist"}
        className={`min-w-0 max-w-[92%] overflow-hidden rounded-xl px-4 py-3 text-sm leading-6 sm:max-w-[78%] sm:px-5 sm:py-4 ${isUser
          ? "bg-aura-accent text-white"
          : "border border-aura-border border-l-4 border-l-aura-accent bg-aura-bg text-aura-fg"
          }`}
      >
        <p
          className={`mb-1 text-[0.6875rem] font-semibold uppercase tracking-wide ${isUser ? "text-purple-100" : "text-aura-muted"
            }`}
        >
          {isUser ? "You" : "Vibe Stylist"}
        </p>
        <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          {displayText}
        </p>
      </div>
    </div>
  );
}