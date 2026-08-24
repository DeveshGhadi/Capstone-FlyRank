import { convertToModelMessages, generateText, Output } from "ai";

import {
  vibeFinalizationModel,
  vibeFinalizationSystemPrompt,
  vibeStylistGenerationSettings,
} from "@/lib/ai/config";
import { vibeSchema } from "@/lib/ai/vibeSchema";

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
    if (!process.env.OPENROUTER_API_KEY) {
      return Response.json(
        { error: "The Vibe Stylist is not configured yet." },
        { status: 503 },
      );
    }

    if (!Array.isArray(body?.messages) || body.messages.length === 0) {
      return Response.json(
        { error: "A non-empty messages array is required." },
        { status: 400 },
      );
    }

    const messages = await convertToModelMessages(body.messages);
    const result = await generateText({
      model: vibeFinalizationModel,
      system: vibeFinalizationSystemPrompt,
      messages,
      output: Output.object({
        schema: vibeSchema,
        name: "AuraFitVibe",
        description: "A validated fashion vibe for AuraFit's next stage.",
      }),
      ...vibeStylistGenerationSettings,
      temperature: 0.2,
      maxOutputTokens: 768,
    });
    const parsedVibe = vibeSchema.safeParse(result.output);

    if (!parsedVibe.success) {
      return Response.json(
        { error: "The Vibe Stylist returned an invalid structured vibe." },
        { status: 502 },
      );
    }

    return Response.json({ vibe: parsedVibe.data });
  } catch {
    return Response.json(
      { error: "The Vibe Stylist could not prepare a structured vibe." },
      { status: 502 },
    );
  }
}