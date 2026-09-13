import {
  pollinationsImageApiKey,
  pollinationsImageConfigured,
  pollinationsImageEndpoint,
  pollinationsImageModel,
  pollinationsImageTimeoutMs,
} from "@/lib/ai/imageConfig";
import { vibeSchema } from "@/lib/ai/vibeSchema";

function buildImagePrompt(vibe) {
  return [
    vibe.imagePrompt,
    `Aesthetic: ${vibe.aesthetic}.`,
    `Mood: ${vibe.mood.join(", ")}.`,
    `Style: ${vibe.style.join(", ")}.`,
    `Colors: ${vibe.colors.join(", ")}.`,
    `Garments: ${vibe.garments.join(", ")}.`,
    `Patterns: ${vibe.patterns.length > 0 ? vibe.patterns.join(", ") : "none specified"}.`,
    `Season: ${vibe.season}.`,
    `Occasion: ${vibe.occasion}.`,
    `Fit or silhouette: ${vibe.fit.join(", ")}.`,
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
    if (body?.vibe === undefined || body?.vibe === null) {
      return Response.json(
        { error: "A structured vibe is required." },
        { status: 400 },
      );
    }

    if (
      typeof body.vibe !== "object" ||
      typeof body.vibe.imagePrompt !== "string" ||
      body.vibe.imagePrompt.trim().length === 0
    ) {
      return Response.json(
        { error: "A non-empty image prompt is required." },
        { status: 400 },
      );
    }

    const parsedVibe = vibeSchema.safeParse(body.vibe);

    if (!parsedVibe.success) {
      return Response.json(
        { error: "The structured vibe is invalid." },
        { status: 400 },
      );
    }

    if (!pollinationsImageConfigured) {
      return Response.json(
        { error: "Image generation is not configured yet." },
        { status: 503 },
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      pollinationsImageTimeoutMs,
    );

    let providerResponse;

    try {
      const payload = {
        model: pollinationsImageModel,
        prompt: buildImagePrompt(parsedVibe.data),
        n: 1,
        size: "1024x1024",
        response_format: "b64_json",
      };

      if (body.seed !== undefined) {
        payload.seed = body.seed;
      }

      providerResponse = await fetch(pollinationsImageEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${pollinationsImageApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!providerResponse.ok) {
      console.error("[/api/image] Pollinations request failed", {
        model: pollinationsImageModel,
        status: providerResponse.status,
      });

      let errorMessage = "The image provider could not generate an image.";
      if (providerResponse.status === 429) {
        errorMessage = "The image provider is currently busy. Please try again in a moment.";
      }

      return Response.json(
        { error: errorMessage },
        { status: 502 },
      );
    }

    let result;

    try {
      result = await providerResponse.json();
    } catch {
      console.error("[/api/image] Pollinations returned invalid JSON", {
        model: pollinationsImageModel,
      });
      return Response.json(
        { error: "The image provider returned an invalid response." },
        { status: 502 },
      );
    }

    const generatedImage = result?.data?.[0];
    const imageDataUrl = generatedImage?.b64_json
      ? `data:${generatedImage.media_type || "image/png"};base64,${generatedImage.b64_json}`
      : generatedImage?.url;

    if (typeof imageDataUrl !== "string" || imageDataUrl.length === 0) {
      console.error("[/api/image] Pollinations response had no image data", {
        model: pollinationsImageModel,
      });
      return Response.json(
        { error: "The image provider returned an invalid response." },
        { status: 502 },
      );
    }

    return Response.json({
      concept: {
        id: crypto.randomUUID(),
        image: {
          dataUrl: imageDataUrl,
          mimeType: generatedImage.media_type || "image/png",
        },
      },
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    console.error("[/api/image] Pollinations request error", {
      name: error instanceof Error ? error.name : "UnknownError",
      timedOut: isTimeout,
      model: pollinationsImageModel,
    });
    
    const errorMessage = isTimeout 
      ? "The image provider took too long to respond. Please try again." 
      : "The image provider could not generate an image.";
      
    return Response.json(
      { error: errorMessage },
      { status: 502 },
    );
  }
}