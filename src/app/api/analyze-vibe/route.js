import { generateText, Output } from "ai";

import {
  openRouterApiKey,
  visualAnalysisGenerationSettings,
  visualAnalysisModel,
  visualAnalysisSystemPrompt,
} from "@/lib/ai/config";
import { vibeSchema } from "@/lib/ai/vibeSchema";
import { visualAttributesSchema } from "@/lib/ai/visualAttributesSchema";

function formatVibeContext(vibe) {
  return [
    `Aesthetic: ${vibe.aesthetic}`,
    `Mood: ${vibe.mood.join(", ")}`,
    `Style: ${vibe.style.join(", ")}`,
    `Colors: ${vibe.colors.join(", ")}`,
    `Garments: ${vibe.garments.join(", ")}`,
    `Patterns: ${vibe.patterns.length > 0 ? vibe.patterns.join(", ") : "none specified"}`,
    `Season: ${vibe.season}`,
    `Occasion: ${vibe.occasion}`,
    `Fit or silhouette: ${vibe.fit.join(", ")}`,
    `Image prompt description: ${vibe.imagePrompt}`,
  ].join("\n");
}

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
        { error: "The Visual Analysis service is not configured yet." },
        { status: 503 },
      );
    }

    if (body?.vibe === undefined || body?.vibe === null) {
      return Response.json(
        { error: "A structured vibe is required." },
        { status: 400 },
      );
    }

    if (typeof body.vibe !== "object") {
      return Response.json(
        { error: "The vibe field must be a valid structured object." },
        { status: 400 },
      );
    }

    const parsedVibe = vibeSchema.safeParse(body.vibe);

    if (!parsedVibe.success) {
      return Response.json(
        { error: "The provided vibe does not conform to the required vibe schema." },
        { status: 400 },
      );
    }

    const vibeContext = formatVibeContext(parsedVibe.data);

    const result = await generateText({
      model: visualAnalysisModel,
      system: visualAnalysisSystemPrompt,
      prompt: `Extract structured visual fashion attributes from this validated fashion vibe:\n\n${vibeContext}`,
      output: Output.object({
        schema: visualAttributesSchema,
        name: "VisualAttributes",
        description: "Extracted visual fashion attributes categorized across colors, clothing, patterns, style, occasion, and season.",
      }),
      ...visualAnalysisGenerationSettings,
    });

    const parsedAttributes = visualAttributesSchema.safeParse(result.output);

    if (!parsedAttributes.success) {
      return Response.json(
        { error: "The visual analysis model returned invalid visual attributes." },
        { status: 502 },
      );
    }

    return Response.json({ attributes: parsedAttributes.data });
  } catch (error) {
    console.error("[/api/analyze-vibe] Attribute extraction failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });

    return Response.json(
      { error: "Unable to extract visual attributes from the vibe." },
      { status: 502 },
    );
  }
}
