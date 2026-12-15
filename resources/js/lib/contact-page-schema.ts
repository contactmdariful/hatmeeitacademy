import { z } from "zod";
import { contactPageDefaults, type ContactPageKey } from "./contact-page";

const shape = Object.fromEntries(Object.keys(contactPageDefaults).map((key) => [key, z.string().trim().min(1, "Enter text").max(1200)])) as Record<ContactPageKey, z.ZodString>;
export const contactPageSchema = z.object(shape);
