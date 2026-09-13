import "server-only";

export const pollinationsImageApiKey = process.env.POLLINATIONS_API_KEY;
export const pollinationsImageModel = "flux";
export const pollinationsImageEndpoint =
  "https://gen.pollinations.ai/v1/images/generations";
export const pollinationsImageTimeoutMs = 120_000;

export const pollinationsImageConfigured = Boolean(pollinationsImageApiKey);