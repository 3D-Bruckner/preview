// What REST and MCP answer and take alike: customers, models, versions, filaments, feedback and API tokens. Written once here, so /api/v1 (rest.ts) and /mcp
// (mcp.ts) can't drift apart.
import * as z from "zod";
import { DRAWING_TEXT_MAX } from "./drawings";
import { getCustomer, type Customer } from "./customers";
import type { Feedback } from "./feedback";
import { FILAMENT_MATERIAL_MAX, FILAMENT_NAME_MAX, type Filament } from "./filaments";
import { customerPath } from "./links";
import { MESSAGE_NAME_MAX, MESSAGE_SUBJECT_MAX, MESSAGE_TEXT_MAX, type MessageTemplate } from "./messages";
import { CATEGORY_MAX, type Model } from "./models";
import type { Runtime } from "./runtime";
import type { Version } from "./versions";

/** A new API token's settings. */
export const tokenInputSchema = z.object({
  name: z.string().trim().min(1).max(60).describe("What it is for, e.g. 'workshop upload'."),
  scope: z.enum(["read", "read+write"]).describe("`read` may only GET; `read+write` may change things (an upload needs it)."),
  expiresInDays: z.number().int().min(1).max(365).nullable().describe("Its lifetime in days; null: it never expires (chosen on purpose)."),
});

export const tokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  scope: z.enum(["read", "read+write"]),
  start: z.string().describe("The token's first characters, to recognise it by."),
  created_at: z.string(),
  expires_at: z.string().nullable(),
  last_used_at: z.string().nullable(),
});

export const newTokenSchema = tokenSchema.extend({ token: z.string().describe("The token itself, shown this once.") });

// ---- customers, models, versions

const ID = z.string().min(1);

export const languageSchema = z.enum(["de", "en"]).describe("The language the customer's page opens in.");

export const customerInputSchema = z.object({
  name: z.string().trim().min(1).max(120).describe("The customer's name, as the workshop knows them."),
  note: z.string().max(2000).optional().describe("A note for the workshop's own use; the customer never sees it."),
  language: languageSchema.optional().describe("The language the customer's page opens in; German when left out."),
});

export const customerPatchSchema = customerInputSchema.partial();

export const linkNameSchema = z.object({
  name: z.string().describe("The address: 3 to 31 lower-case letters, digits and single hyphens, e.g. demo for <base>/demo."),
});

export const customerSchema = z.object({
  id: ID,
  name: z.string(),
  note: z.string().nullable(),
  language: z.enum(["de", "en"]),
  link_url: z.string().nullable().describe("The customer's link, secret unless the operator chose its name; null once revoked."),
  admin_url: z.string().describe("The customer's page in the web app, for the person who runs preview."),
  created_at: z.string(),
  last_seen_at: z.string().nullable().describe("When the customer last opened their link; null: never. Opens by the signed-in operator don't count."),
});

export const modelInputSchema = z.object({
  customerId: ID.describe("The customer the model is for (list_customers)."),
  title: z.string().trim().min(1).max(160).describe("What the customer sees as the model's name."),
  description: z.string().max(4000).optional().describe("What the customer sees under the title, as Markdown (no HTML or images)."),
  category: z
    .string()
    .max(CATEGORY_MAX)
    .optional()
    .describe("What the customer's page groups it under, e.g. Küche; use one the customer's models already have (list_models) where it fits."),
});

export const categoryRenameSchema = z.object({
  from: z.string().min(1).describe("The category as it is, in any case (list_models)."),
  to: z.string().max(CATEGORY_MAX).describe("Its new name; another category's name joins the two, an empty one removes it from the models."),
});

export const modelPatchSchema = modelInputSchema.omit({ customerId: true }).partial();

export const modelOrderSchema = z.object({
  ids: z.array(ID).min(1).max(1000).describe("Models of the customer (list_models), in the order wanted; those left out follow as they were."),
});

export const modelSchema = z.object({
  id: ID,
  customer_id: ID,
  title: z.string(),
  description: z.string().nullable(),
  category: z.string().nullable().describe("What the customer's page groups it under; null: none."),
  link_url: z.string().nullable().describe("The link that opens this model for its customer; null when the customer's link is revoked."),
  admin_url: z.string().describe("The model's page in the web app, for the person who runs preview."),
  created_at: z.string(),
  updated_at: z.string(),
});

export const figuresSchema = z.object({
  source: z
    .enum(["file", "slicer"])
    .describe(
      "file: Bambu Studio's own slice in the 3MF; slicer: the slicing service's, with the project's own settings (its fixed profiles for a file without any).",
    ),
  seconds: z.number().int().describe("Print time in seconds."),
  grams: z.number().describe("Weight in grams, the whole model."),
  filaments: z.array(z.object({ slot: z.number().int(), type: z.string().nullable(), color: z.string().nullable().describe("#rrggbb"), grams: z.number() })),
});

export const drawingSchema = z.object({
  id: ID,
  kind: z.enum(["png", "svg", "pdf"]),
  text: z.string().nullable().describe("What the customer reads to it (Markdown); null: nothing."),
});

export const drawingsPatchSchema = z.object({
  order: z.array(z.string().min(1)).optional().describe("Drawing ids, the first shown first; those left out follow as they were."),
  texts: z
    .array(
      z.object({
        id: z.string().min(1).describe("The drawing's id (list_versions)."),
        text: z.string().max(DRAWING_TEXT_MAX).describe("What the customer reads to it, as Markdown (no HTML or images); empty clears it."),
      }),
    )
    .optional()
    .describe("The texts to change; the other drawings keep theirs."),
});

export const versionSchema = z.object({
  id: ID,
  model_id: ID,
  number: z.number().int(),
  note: z.string().nullable(),
  created_at: z.string(),
  parts: z.number().int().nullable().describe("How many parts its 3MF has; null until its 3MF has been read (reread_facts)."),
  drawings: z.array(drawingSchema),
  figures: figuresSchema.nullable().describe("What printing the whole model takes; null while there are none (see slicing)."),
  slicing: z
    .enum(["pending", "failed"])
    .nullable()
    .describe("pending: the slicing service will answer for a 3MF without figures of its own; failed: it couldn't (slicing_error); null otherwise."),
  slicing_error: z.string().nullable().describe("Why the slicing failed (the service's reason, such as off_plate or too_large)."),
  seen_at: z.string().nullable().describe("When the customer last viewed this version; null: never. Views by the signed-in operator don't count."),
});

export const sliceSchema = z.object({ slicing: z.literal("pending") });

export const factsReadSchema = z.object({ parts: z.number().int().describe("How many parts the version's 3MF has.") });

export const customerJson = (base: string, c: Customer): z.infer<typeof customerSchema> => ({
  id: c.id,
  name: c.name,
  note: c.note,
  language: c.language,
  link_url: c.link ? `${base}${customerPath(c.link)}` : null,
  admin_url: `${base}/customers/${c.id}`,
  created_at: c.createdAt,
  last_seen_at: c.lastSeenAt,
});

/** `customer` is the model's customer: its link decides the model's. */
export const modelJson = (base: string, m: Model, customer: Customer): z.infer<typeof modelSchema> => ({
  id: m.id,
  customer_id: m.customerId,
  title: m.title,
  description: m.description,
  category: m.category,
  link_url: customer.link ? `${base}${customerPath(customer.link)}/${m.id}` : null,
  admin_url: `${base}/models/${m.id}`,
  created_at: m.createdAt,
  updated_at: m.updatedAt,
});

export const versionJson = (v: Version): z.infer<typeof versionSchema> => ({
  id: v.id,
  model_id: v.modelId,
  number: v.number,
  note: v.note,
  created_at: v.createdAt,
  parts: v.parts,
  drawings: v.drawings,
  figures: v.figures,
  slicing: v.slicing,
  slicing_error: v.reason,
  seen_at: v.seenAt,
});

/** The model as answered: its customer's link decides its own. */
export function modelOf(rt: Runtime, m: Model): z.infer<typeof modelSchema> {
  const customer = getCustomer(rt, m.customerId);
  if (!customer.ok) throw new Error(`model ${m.id} has no customer ${m.customerId}`);
  return modelJson(rt.config.publicUrl, m, customer.value);
}

/** A version that was deleted. */
export const deletedModelSchema = z.object({ id: ID, customer_id: ID, versions: z.number().int() });
export const deletedModel = (m: { id: string; customerId: string; versions: number }): z.infer<typeof deletedModelSchema> => ({
  id: m.id,
  customer_id: m.customerId,
  versions: m.versions,
});

export const downloadSchema = z.object({ url: z.string(), expires_at: z.string(), filename: z.string(), size: z.number().int() });
export const downloadJson = (d: { url: string; expiresAt: string; filename: string; size: number }): z.infer<typeof downloadSchema> => ({
  url: d.url,
  expires_at: d.expiresAt,
  filename: d.filename,
  size: d.size,
});

export const deletedVersionSchema = z.object({ id: ID, model_id: ID, number: z.number().int() });
export const deletedVersion = (v: { id: string; modelId: string; number: number }): z.infer<typeof deletedVersionSchema> => ({
  id: v.id,
  model_id: v.modelId,
  number: v.number,
});

// ---- Message templates

export const messageInputSchema = z.object({
  name: z.string().trim().min(1).max(MESSAGE_NAME_MAX).describe("What the operator picks it by; no two share one."),
  subject: z.string().max(MESSAGE_SUBJECT_MAX).optional().describe("The mail's subject, one line; WhatsApp has none."),
  text: z.string().trim().min(1).max(MESSAGE_TEXT_MAX).describe("The message, free text. {name} becomes the customer's first name, {link} their link."),
});

export const messagePatchSchema = messageInputSchema.partial();

export const messageSchema = z.object({ id: ID, name: z.string(), subject: z.string(), text: z.string(), created_at: z.string() });

export const messageJson = (m: MessageTemplate): z.infer<typeof messageSchema> => ({
  id: m.id,
  name: m.name,
  subject: m.subject,
  text: m.text,
  created_at: m.createdAt,
});

// ---- Filaments

export const filamentInputSchema = z.object({
  name: z.string().trim().min(1).max(FILAMENT_NAME_MAX).describe('What the customer sees in the picker, e.g. "Bambu Grün".'),
  material: z
    .string()
    .trim()
    .min(1)
    .max(FILAMENT_MATERIAL_MAX)
    .describe("As the slicer writes it, e.g. PLA or PETG; with the colour it names a file's filament."),
  color: z.string().describe("#rrggbb, e.g. #00ae42."),
  available: z.boolean().optional().describe("Whether the customer can pick it (default true); false keeps it without offering it."),
});

export const filamentPatchSchema = filamentInputSchema.partial().extend({
  position: z.number().int().min(1).optional().describe("Its place in the picker, from 1; equal places keep the order they were made in."),
});

export const filamentSchema = z.object({
  id: ID,
  name: z.string(),
  material: z.string(),
  color: z.string(),
  available: z.boolean(),
  position: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const filamentJson = (f: Filament): z.infer<typeof filamentSchema> => ({
  id: f.id,
  name: f.name,
  material: f.material,
  color: f.color,
  available: f.available,
  position: f.position,
  created_at: f.createdAt,
  updated_at: f.updatedAt,
});

// ---- Feedback

export const feedbackFilterSchema = z.object({
  customerId: ID.optional().describe("Only this customer's (list_customers)."),
  modelId: ID.optional().describe("Only on this model's versions (list_models)."),
  unseen: z.boolean().optional().describe("true: only what hasn't been seen in the web app or marked with mark_feedback_seen."),
});

export const feedbackSchema = z.object({
  id: ID,
  customer_id: ID,
  customer_name: z.string(),
  model_id: ID,
  model_title: z.string(),
  version_id: ID,
  version_number: z.number(),
  comment: z.string().nullable(),
  wishes: z
    .array(
      z.object({
        part: z.string().describe("The part's key in the version's facts."),
        part_name: z.string().nullable(),
        filament: z.object({ id: ID, name: z.string(), material: z.string(), color: z.string() }).describe("As it was when the wish was sent."),
      }),
    )
    .describe("A filament per part the customer would like."),
  created_at: z.string(),
  seen_at: z.string().nullable().describe("When it was seen in the web app; null: new."),
  admin_url: z.string().describe("The model's page in the web app, where the feedback is listed under its version."),
});

export const feedbackJson = (publicUrl: string, f: Feedback): z.infer<typeof feedbackSchema> => ({
  id: f.id,
  customer_id: f.customerId,
  customer_name: f.customerName,
  model_id: f.modelId,
  model_title: f.modelTitle,
  version_id: f.versionId,
  version_number: f.versionNumber,
  comment: f.comment,
  wishes: f.wishes.map((w) => ({ part: w.part, part_name: w.partName, filament: w.filament })),
  created_at: f.createdAt,
  seen_at: f.seenAt,
  admin_url: `${publicUrl}/models/${f.modelId}`,
});

export const markSeenSchema = z.object({ ids: z.array(ID).min(1).max(100).describe("The feedback's ids (list_feedback).") });
