import { isStoreEmail } from "./store-contact.js";
import { z } from "zod";
import type Database from "better-sqlite3";
export const seoFields = z
  .object({
    keywords: z.string().max(512).default(""),
    title: z.string().max(160).trim().default(""),
    description: z.string().max(500).trim().default(""),
    image: z
      .string()
      .max(2048)
      .trim()
      .refine(
        (value) => !value || /^https?:\/\//i.test(value),
        "Use an HTTP(S) URL",
      )
      .default(""),
  })
  .strict();
const optionalPublicUrl = z
  .string()
  .max(2048)
  .refine(
    (value) => !value || /^https?:\/\//i.test(value),
    "Use an HTTP(S) URL",
  )
  .optional();
const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        /^https?:\/\//i.test(value) &&
        !!url.hostname &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Enter a valid URL starting with http:// or https://.")
  .optional();
export const presentationSchema = z
  .object({
    logo: optionalPublicUrl,
    operator: z.string().trim().max(64).optional(),
    terms: httpUrl,
    privacy: httpUrl,
    copyright: z.string().max(300).optional(),
    description: z.string().max(500).default(""),
    contact: z
      .string()
      .trim()
      .max(2048)
      .refine(
        (value) =>
          !value || isStoreEmail(value) || httpUrl.safeParse(value).success,
        "Enter a valid email address or a URL starting with http:// or https://.",
      )
      .default(""),
    social: z
      .string()
      .max(2048)
      .refine(
        (value) => !value || /^https?:\/\//i.test(value),
        "Use an HTTP(S) URL",
      )
      .default(""),
    seo: z.record(z.string().max(256), seoFields).default({}),
  })
  .strict();
// Stored records retain the link rules supported before write validation tightened.
const storedPresentationSchema = presentationSchema.extend({
  terms: z
    .string()
    .max(2048)
    .refine((value) => !value || /^https?:/i.test(value))
    .optional(),
  privacy: z
    .string()
    .max(2048)
    .refine((value) => !value || /^https?:/i.test(value))
    .optional(),
  contact: z
    .string()
    .max(2048)
    .refine(
      (value) =>
        !value ||
        /^(https?:|mailto:)/i.test(value) ||
        z.email().safeParse(value).success,
      "Use an HTTP(S) or mailto link",
    )
    .default(""),
});

/** Full-resource PUTs may preserve legacy values, but changed links use current rules. */
export function parsePresentationUpdate(body: unknown, current: Presentation) {
  return presentationSchema
    .extend({
      terms: presentationSchema.shape.terms.or(z.literal(current.terms)),
      privacy: presentationSchema.shape.privacy.or(z.literal(current.privacy)),
      contact: presentationSchema.shape.contact.or(z.literal(current.contact)),
    })
    .safeParse(body);
}
export type Presentation = z.infer<typeof presentationSchema>;
export function getPresentation(db: Database.Database): Presentation {
  const row = db
    .prepare("SELECT content FROM showcase_presentation WHERE id=1")
    .get() as { content: string };
  return storedPresentationSchema.parse(JSON.parse(row.content));
}
