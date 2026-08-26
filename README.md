# AuraFit

## Project Overview
AuraFit is an AI-powered outfit and aesthetic generator designed to translate moods, feelings, and vibes into visual fashion inspiration and e-commerce product matches. 

*AuraFit is currently implemented as the deployed project skeleton. AI image generation, visual analysis, product matching, and e-commerce functionality will be implemented in subsequent milestones.*

## Tech Stack
* **Framework:** Next.js (App Router)
* **Styling:** Tailwind CSS
* **Language:** JavaScript / TypeScript

## Current Features
* Persistent top-level navigation layout across all pages.
* Fully structured routing placeholder architecture.
* Functional system health check page with live server-side data fetching.
* Responsive design tested across mobile (375px) and desktop (1280px) viewports.

## Routes
* `/` — Home landing page skeleton
* `/generate` — AI generation workflow placeholder
* `/explore` — Aesthetic categories and community vibe exploration
* `/products` — Mock e-commerce product catalog and filter structure
* `/history` — User session vibe history log
* `/health` — Live server status and data-fetching verification endpoint

## Local Setup
1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd capstone-flyrank
   ```

## Environment Variables
Configure these values in Vercel before deploying:

* `OPENROUTER_API_KEY` - server-side OpenRouter API key. Do not prefix with `NEXT_PUBLIC_`.
* `NEXT_PUBLIC_APP_URL` - public application URL.
* `NEXT_PUBLIC_HEALTH_API_URL` - public health-check data endpoint.

## FE-06 — Streaming AI Chat Interface

This section documents the implementation of the AI-powered Vibe Stylist chat interface, which serves as the frontend for defining a user's aesthetic vision.

1. **Assignment objective**: Build a robust, real-time streaming AI chat interface using the Vercel AI SDK to help users brainstorm their fashion "vibe".
2. **AuraFit Vibe Stylist concept**: An AI assistant that interacts conversationally to narrow down a user's mood, aesthetics, and colors before generating a final structured summary.
3. **Architecture**: Client-side chat UI communicating with server-side Next.js App Router API routes to securely fetch AI responses.
4. **Technologies used**: Next.js App Router, React, Tailwind CSS, Vercel AI SDK (`useChat`, `streamText`, `generateText`), OpenRouter AI SDK Provider, Zod.
5. **API route**: `/api/chat` handles standard streaming text conversation, while `/api/vibe` produces the final structured validation.
6. **AI configuration module**: `src/lib/ai/config.js` centralized the OpenRouter model settings and system prompts behind a `server-only` boundary.
7. **Chat component structure**: `Chat.jsx` manages state and layout, wrapping `MessageList.jsx` (for rendering dialogue), `ChatInput.jsx` (for user entry), and `VibeSummary.jsx` (for displaying the final structured output).
8. **Streaming behavior**: Uses true HTTP streaming to deliver the model's response token-by-token directly into the UI.
9. **Stop behavior**: Users can interrupt generation mid-stream. The interface marks the message as interrupted, refocuses the input, and immediately allows a follow-up prompt.
10. **Auto-scroll behavior**: Smoothly tracks incoming tokens if the user is at the bottom, stops tracking if the user manually scrolls upward, and provides a "Jump to latest" affordance.
11. **Structured Vibe output**: Upon completion, the chat history is processed through `/api/vibe` to produce a Zod-validated structured JSON payload (aesthetic, mood, styling, colors) that serves as the handoff point for the future AuraFit image-generation pipeline.
12. **Environment variables**: `OPENROUTER_API_KEY` is strictly a server-side secret (no `NEXT_PUBLIC_` prefix) to ensure security.
13. **Local development setup**: See the `Local Setup` and `Environment Variables` sections above. Ensure `.env.local` contains valid API keys.
14. **Production deployment**: Ready for 1-click Vercel deployment. Requires configuring `OPENROUTER_API_KEY` in the Vercel dashboard prior to deployment.

