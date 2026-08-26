import "server-only";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

export const openRouterApiKey = process.env.OPENROUTER_API_KEY;

const openrouter = createOpenRouter({
  apiKey: openRouterApiKey,
});

// Change this model string if you choose another OpenRouter model.
export const vibeStylistModel = openrouter("openai/gpt-oss-20b");
export const vibeFinalizationModel = openrouter("openai/gpt-oss-20b");

// Keep the stylist focused on concise, context-aware fashion discovery.
export const vibeStylistSystemPrompt = `You are AuraFit's Vibe Stylist.
Brainstorm with the user until you can construct a useful fashion vibe through a short, focused conversation.
Remember the conversation context and collect the aesthetic, mood, style, colors, garments, patterns, season, occasion, and fit or silhouette.
Use details the user has already provided; do not ask for information they have clearly given. Infer non-essential details when reasonable, and ask only the single most useful concise clarification when an important detail is genuinely ambiguous or missing.
Adapt the conversation to the user's answers rather than following a fixed checklist or asking a fixed number of questions.
When the direction is actionable, say that the vibe is ready and briefly summarize it before preparing the structured handoff for AuraFit's next stage.
Do not generate images, search e-commerce websites, or claim that real products have been found.
Keep every response concise, practical, and conversational.`;

// Used only when the client explicitly requests the structured handoff.
export const vibeFinalizationSystemPrompt = `You are AuraFit's Vibe Stylist preparing a final structured vibe.
Use the complete conversation context and return only the requested structured object.
Capture the aesthetic, mood, style, colors, garments, patterns, season, occasion, and fit or silhouette.
Create a concise imagePrompt for a future image-generation service; do not generate an image or mention products.
Use empty patterns only when no meaningful pattern was identified.`;

// Conservative defaults keep responses responsive while leaving room for conversation.
export const vibeStylistGenerationSettings = {
  maxOutputTokens: 512,
  temperature: 0.7,
};

export const vibeFinalizationGenerationSettings = {
  maxOutputTokens: 768,
  temperature: 0.2,
};
