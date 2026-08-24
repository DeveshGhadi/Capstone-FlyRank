import { z } from "zod";

export const vibeSchema = z.object({
  aesthetic: z.string().trim().min(1),
  mood: z.array(z.string().trim().min(1)).min(1),
  style: z.array(z.string().trim().min(1)).min(1),
  colors: z.array(z.string().trim().min(1)).min(1),
  garments: z.array(z.string().trim().min(1)).min(1),
  patterns: z.array(z.string().trim().min(1)),
  season: z.string().trim().min(1),
  occasion: z.string().trim().min(1),
  fit: z.array(z.string().trim().min(1)).min(1),
  imagePrompt: z.string().trim().min(1).max(600),
});