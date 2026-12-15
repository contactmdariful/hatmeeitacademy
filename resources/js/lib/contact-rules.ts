import { z } from "zod";
export const inquiryCategories = ["general", "courses", "enrollment", "payments", "membership", "technical"] as const;
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(255),
  phone: z.string().trim().max(30).default(""),
  category: z.enum(inquiryCategories).default("general"),
  message: z.string().trim().min(5, "Write a short message").max(3000),
});