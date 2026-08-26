import { convertToModelMessages, streamText } from "ai";

import {
  openRouterApiKey,
  vibeStylistGenerationSettings,
  vibeStylistModel,
  vibeStylistSystemPrompt,
} from "@/lib/ai/config";

export async function POST(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "The request body must be valid JSON." },
      { status: 400 },
    );
  }

  try {
    if (!openRouterApiKey) {
      return Response.json(
        { error: "The Vibe Stylist is not configured yet." },
        { status: 503 },
      );
    }

    if (!Array.isArray(body?.messages)) {
      return Response.json(
        { error: "A messages array is required." },
        { status: 400 },
      );
    }

    const hasUserMessage = body.messages.some(
      (message) =>
        message?.role === "user" &&
        (typeof message.content === "string"
          ? message.content.trim().length > 0
          : message.parts?.some(
            (part) => part.type === "text" && part.text?.trim().length > 0,
          )),
    );

    if (!hasUserMessage) {
      return Response.json(
        { error: "Please enter a message before starting a conversation." },
        { status: 400 },
      );
    }

    const messages = await convertToModelMessages(body.messages);
    const result = streamText({
      model: vibeStylistModel,
      system: vibeStylistSystemPrompt,
      messages,
      ...vibeStylistGenerationSettings,
    });

    return result.toUIMessageStreamResponse({
      onError: () => "The Vibe Stylist could not complete the response.",
    });
  } catch {
    return Response.json(
      { error: "The Vibe Stylist is temporarily unavailable." },
      { status: 500 },
    );
  }
}
