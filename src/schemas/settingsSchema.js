import { z } from 'zod';

export const settingsSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  theme: z.enum(['light', 'dark', 'system'], { 
    errorMap: () => ({ message: 'Please select a valid theme' }) 
  }),
  language: z.string().min(1, 'Please select a preferred language'),
  notifications: z.boolean(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"] // Attaches the error to the confirmPassword field
});