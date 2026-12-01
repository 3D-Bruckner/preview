// The MCP tools at /mcp (conventions: architecture/mcp-first): the kit's defineTool over the same domain functions REST calls, each tool
// mirrored by the REST operation that names it (rest.ts; checkOpsMirrorTools in rest.test.ts). What Claude needs before a call is in the
// descriptions; what only matters after it is in each result's `guidance`, built from what the call did, and written only here (REST
// stays plain data). The shapes are shared with REST (shapes.ts). A domain refusal is the kit's `refuse`, its message the domain's
// English one.
import { refused } from "next-app-kit/outcome";
import { defineTool, refuse, type McpContext, type Tool } from "next-app-kit/mcp";
import { createApiToken, listApiTokens, revokeApiToken } from "next-app-kit/tokens";
import * as z from "zod";
import { createCustomer, deleteCustomer, getCustomer, listCustomers, renewLink, revokeLink, setLinkName, updateCustomer, type Customer } from "./customers";
import { rereadFacts } from "./facts";
import { listFeedback, markFeedbackSeen } from "./feedback";
import { createFilament, deleteFilament, listFilaments, updateFilament, type FilamentInput } from "./filaments";
import { addVersion, deleteVersion, versionDownload } from "./files";
import { createUploadTool, uploadOwner } from "next-app-kit/uploads";
import { customerPath } from "./links";
import { createMessageTemplate, deleteMessageTemplate, listMessageTemplates, updateMessageTemplate, type MessageInput } from "./messages";
import { updateDrawings } from "./drawings";
import { createModel, deleteModel, getModel, listModels, orderModels, renameCategory, updateModel } from "./models";
import type { Runtime } from "./runtime";
import {
  customerInputSchema,
  customerJson,
  customerPatchSchema,
  customerSchema,
  factsReadSchema,
  feedbackFilterSchema,
  feedbackJson,
  feedbackSchema,
  markSeenSchema,
  messageInputSchema,
  messageJson,
  messagePatchSchema,
  messageSchema,
  deletedModel,
  deletedModelSchema,
  deletedVersion,
  deletedVersionSchema,
  downloadJson,
  downloadSchema,
  linkNameSchema,
  filamentInputSchema,
  filamentJson,
  filamentPatchSchema,
  filamentSchema,
  sliceSchema,
  modelInputSchema,
  categoryRenameSchema,
  drawingSchema,
  drawingsPatchSchema,
  modelOrderSchema,
  modelOf,
  modelPatchSchema,
  modelSchema,
  newTokenSchema,
  tokenInputSchema,
  tokenSchema,
  versionJson,
  versionSchema,
} from "./shapes";
import { listVersions } from "./versions";
import { resliceVersion } from "./figures";

/** What a customer's link is now, as one line. */
const customerLinkGuidance = (c: Customer): string[] => [
  c.link
    ? "Their link is in link_url; renew_link replaces it (the old one stops working), revoke_link takes it away."
    : "Their link is revoked, so nobody can open their page; renew_link makes a new one.",
];

const UPLOAD = (modelId: string) =>
  `To add a version: create_upload for the 3MF (and for each preview or drawing), send each file from a shell, then add_version with modelId ${modelId}. Ask the person first: the customer sees a version on their link at once.`;

/** The server's own text: what a client may drop, so nothing here is needed after a call (that is each result's guidance). */
export const MCP_INSTRUCTIONS = [
  "Preview keeps 3D models (3MF files, in numbered versions) for customers and shows them view-only behind a secret link per customer.",
  "Whoever runs it signs in here; customers never do, they only open their link.",
  "A version's files are sent to a URL create_upload gives out (curl from a shell), then add_version takes them; every version is visible on the customer's link at once.",
].join(" ");

const SERVER_INFO = { name: "preview", version: "1" };

const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const DELETE = { readOnlyHint: false, destructiveHint: true, openWorldHint: false } as const;

/** The tools over `rt`, each acting for the caller the kit found (who). */
export function mcpTools(rt: Runtime): Tool[] {
  const base = rt.config.publicUrl;
  return [
    // Customers
    defineTool({
      name: "list_customers",
      description: "List the customers by name, each with the link their page opens by (null when revoked).",
      input: z.object({}),
      output: z.object({ customers: z.array(customerSchema) }),
      annotations: READ,
      handle: async () => {
        const customers = listCustomers(rt).map((c) => customerJson(base, c));
        return {
          customers,
          guidance: [
            customers.length === 0
              ? "No customers yet; create_customer makes one and its link."
              : "get_customer shows one; list_models with a customerId shows their models.",
          ],
        };
      },
    }),
    defineTool({
      name: "create_customer",
      description:
        "Add a customer and make the secret link they open their page by. Ask for their name and the language their page should open in (German unless told otherwise).",
      input: customerInputSchema,
      output: customerSchema,
      annotations: WRITE,
      handle: async (input) => {
        const c = createCustomer(rt, input);
        if (!c.ok) return refused(c);
        const json = customerJson(base, c.value);
        return {
          ...json,
          guidance: [
            `Their link is ${json.link_url}: send it to them; it shows whatever models they have, view-only, and nothing yet.`,
            `create_model with customerId ${json.id} adds their first model.`,
          ],
        };
      },
    }),
    defineTool({
      name: "update_customer",
      description: "Change a customer's name, note or language; only what is given changes (an empty note clears it). The link stays the same.",
      input: customerPatchSchema.extend({ id: z.string().min(1).describe("The customer's id (list_customers).") }),
      output: customerSchema,
      annotations: WRITE,
      handle: async ({ id, ...patch }) => {
        const c = updateCustomer(rt, id, patch);
        if (!c.ok) return refused(c);
        return { ...customerJson(base, c.value), guidance: ["Changed. The customer's link is the same as before."] };
      },
    }),
    defineTool({
      name: "get_customer",
      description: "One customer with their link (null when revoked).",
      input: z.object({ id: z.string().min(1).describe("The customer's id (list_customers).") }),
      output: customerSchema,
      annotations: READ,
      handle: async ({ id }) => {
        const c = getCustomer(rt, id);
        if (!c.ok) return refused(c);
        return { ...customerJson(base, c.value), guidance: customerLinkGuidance(c.value) };
      },
    }),
    defineTool({
      name: "renew_link",
      description: "Give a customer a new link; the old one stops working at once. Use it when a link got out, or after revoke_link.",
      input: z.object({ id: z.string().min(1).describe("The customer's id.") }),
      output: customerSchema,
      annotations: WRITE,
      handle: async ({ id }) => {
        const c = renewLink(rt, id);
        if (!c.ok) return refused(c);
        const json = customerJson(base, c.value);
        return { ...json, guidance: [`The old link stopped working. The new one is ${json.link_url}; send it to the customer.`] };
      },
    }),
    defineTool({
      name: "set_link_name",
      description:
        "Give a customer an address of the operator's choice (<base>/<name>) in place of their link, which stops working at once. Anyone who guesses the name sees the customer's models, so it is for what may be public, such as a demo; ask the person before doing it for a real customer.",
      input: linkNameSchema.extend({ id: z.string().min(1).describe("The customer's id.") }),
      output: customerSchema,
      annotations: DELETE,
      handle: async ({ id, name }) => {
        const c = setLinkName(rt, id, name);
        if (!c.ok) return refused(c);
        return { ...customerJson(base, c.value), guidance: ["The old link no longer works. Anyone can guess this one; renew_link makes a secret one again."] };
      },
    }),
    defineTool({
      name: "revoke_link",
      description: "Take a customer's link away: nothing opens their page until renew_link makes a new one.",
      input: z.object({ id: z.string().min(1).describe("The customer's id.") }),
      output: customerSchema,
      annotations: DELETE,
      handle: async ({ id }) => {
        const c = revokeLink(rt, id);
        if (!c.ok) return refused(c);
        return { ...customerJson(base, c.value), guidance: ["The link no longer opens anything and the customer sees no models; renew_link makes a new one."] };
      },
    }),
    defineTool({
      name: "delete_customer",
      description:
        "Delete a customer for good, with their link, models, versions, files and feedback; it can't be undone. Ask the person first. To only close their page, use revoke_link.",
      input: z.object({ id: z.string().min(1).describe("The customer's id.") }),
      output: z.object({ id: z.string(), models: z.number().int() }),
      annotations: DELETE,
      handle: async ({ id }) => {
        const d = deleteCustomer(rt, id);
        if (!d.ok) return refused(d);
        return { ...d.value, guidance: [`Deleted for good, with ${d.value.models} model(s), their files and feedback; their link opens nothing any more.`] };
      },
    }),
    // Models
    defineTool({
      name: "list_models",
      description:
        "List models: all of them, newest first, or one customer's, in the order their page shows; each with its category and the link that opens it for its customer.",
      input: z.object({ customerId: z.string().min(1).optional().describe("Only this customer's models (list_customers).") }),
      output: z.object({ models: z.array(modelSchema) }),
      annotations: READ,
      handle: async ({ customerId }) => {
        const models = listModels(rt, { customerId }).map((m) => modelOf(rt, m));
        return {
          models,
          guidance: [
            models.length === 0
              ? "No models; create_model adds one for a customer."
              : "list_versions shows a model's versions; order_models changes a customer's order, update_model one model's category, rename_category a whole one.",
          ],
        };
      },
    }),
    defineTool({
      name: "create_model",
      description:
        "Add a model for a customer (list_customers). Ask for its title and, if wanted, a line of description and a category (one the customer's models already have where it fits: list_models). It comes first on their page (order_models moves it) and has no versions until one is uploaded.",
      input: modelInputSchema,
      output: modelSchema,
      annotations: WRITE,
      handle: async (input) => {
        const m = createModel(rt, input);
        if (!m.ok) return refused(m);
        const json = modelOf(rt, m.value);
        return {
          ...json,
          guidance: [
            UPLOAD(json.id),
            json.link_url
              ? `Its link is ${json.link_url}; it shows nothing until a version is uploaded.`
              : "The customer's link is revoked, so nobody can open it; renew_link makes a new one.",
          ],
        };
      },
    }),
    defineTool({
      name: "update_model",
      description: "Change a model's title, description or category; only what is given changes (an empty description or category clears it).",
      input: modelPatchSchema.extend({ id: z.string().min(1).describe("The model's id (list_models).") }),
      output: modelSchema,
      annotations: WRITE,
      handle: async ({ id, ...patch }) => {
        const m = updateModel(rt, id, patch);
        if (!m.ok) return refused(m);
        return { ...modelOf(rt, m.value), guidance: ["Changed; the customer sees it on their next visit."] };
      },
    }),
    defineTool({
      name: "order_models",
      description:
        "Put a customer's models in the order their page shows. The given ones come first, in the given order; those left out follow as they were, so one id moves that model to the top.",
      input: modelOrderSchema.extend({ customerId: z.string().min(1).describe("The customer (list_customers).") }),
      output: z.object({ models: z.array(modelSchema) }),
      annotations: WRITE,
      handle: async ({ customerId, ids }) => {
        const o = orderModels(rt, customerId, ids);
        if (!o.ok) return refused(o);
        return {
          models: o.value.map((m) => modelOf(rt, m)),
          guidance: ["The customer sees this order on their next visit, unless they sort by date or name; the categories follow it too."],
        };
      },
    }),
    defineTool({
      name: "rename_category",
      description:
        "Rename a category on all of a customer's models that have it. Another category's name joins the two and an empty one removes the category (the models stay); neither can be undone in one step, so ask the person first.",
      input: categoryRenameSchema.extend({ customerId: z.string().min(1).describe("The customer (list_customers).") }),
      output: z.object({ models: z.array(modelSchema) }),
      annotations: WRITE,
      handle: async ({ customerId, from, to }) => {
        const r = renameCategory(rt, customerId, { from, to });
        if (!r.ok) return refused(r);
        return {
          models: r.value.map((m) => modelOf(rt, m)),
          guidance: [`Changed on ${r.value.length} model(s); the customer sees it on their next visit.`],
        };
      },
    }),
    defineTool({
      name: "delete_model",
      description:
        "Delete a model for good, with all its versions, files and feedback; it can't be undone. Ask the person first. To delete one version, use delete_version.",
      input: z.object({ id: z.string().min(1).describe("The model's id (list_models).") }),
      output: deletedModelSchema,
      annotations: DELETE,
      handle: async ({ id }) => {
        const d = deleteModel(rt, id);
        if (!d.ok) return refused(d);
        return {
          ...deletedModel(d.value),
          guidance: [
            `Deleted for good, with ${d.value.versions} version(s), their files and feedback; the customer and their other models stay, and a link to this model opens nothing any more.`,
          ],
        };
      },
    }),
    defineTool({
      name: "list_versions",
      description: "A model's versions, newest first, each with its number, note and drawings.",
      input: z.object({ modelId: z.string().min(1).describe("The model's id (list_models).") }),
      output: z.object({ versions: z.array(versionSchema) }),
      annotations: READ,
      handle: async ({ modelId }) => {
        const v = listVersions(rt, modelId);
        if (!v.ok) return refused(v);
        return {
          versions: v.value.map(versionJson),
          guidance: [v.value.length === 0 ? `No versions yet. ${UPLOAD(modelId)}` : `The customer sees all ${v.value.length} on their link, the newest first.`],
        };
      },
    }),
    createUploadTool(rt.uploads()),
    defineTool({
      name: "add_version",
      description:
        "Add a model's next version from files sent with create_upload: the 3MF, a PNG preview (needed only when the 3MF has no picture of its own) and up to 10 drawings (PNG, SVG or PDF). The customer sees it on their link at once. Ask the person first.",
      input: z.object({
        modelId: z.string().min(1).describe("The model's id (list_models)."),
        threemf: z.string().min(1).describe("The 3MF's upload_id."),
        preview: z.string().min(1).optional().describe("The PNG preview's upload_id."),
        drawings: z.array(z.string().min(1)).max(10).optional().describe("The drawings' upload_ids, in order."),
        note: z.string().optional().describe("What is new, for the customer."),
      }),
      output: versionSchema,
      annotations: WRITE,
      handle: async ({ modelId, threemf, preview, drawings = [], note }, who) => {
        const taken = await rt.uploads().take(uploadOwner(who), [threemf, ...(preview ? [preview] : []), ...drawings]);
        if ("error" in taken) return refuse(taken.error);
        // Until the version stands, its files stay for another try.
        let added = false;
        try {
          const limit = rt.config.maxUploadMb;
          if (taken.files.reduce((sum, f) => sum + f.size, 0) > limit * 1024 * 1024) return refuse(`the files together are over the limit of ${limit} MB`);
          const [model, ...rest] = taken.files;
          const v = await addVersion(rt, modelId, { threemf: model!, preview: preview ? rest[0] : undefined, drawings: preview ? rest.slice(1) : rest, note });
          if (!v.ok) return refused(v);
          added = true;
          const m = getModel(rt, modelId);
          const c = m.ok ? getCustomer(rt, m.value.customerId) : m;
          const link = c.ok ? c.value.link : null;
          return {
            ...versionJson(v.value),
            guidance: [
              link
                ? `Version ${v.value.number} is on the customer's link now: ${base}${customerPath(link)}/${modelId}.`
                : `Version ${v.value.number} is added, but the customer's link is revoked, so nobody can open it; renew_link makes a new one.`,
              ...(v.value.parts === 0
                ? [
                    'Its 3MF holds no 3D model (Bambu Studio\'s "Export plate sliced file" leaves it out), so the customer sees nothing in 3D. Tell the person, and offer to upload the project ("Save project") instead.',
                  ]
                : []),
              "list_versions says how its slicing goes; delete_version takes it back.",
              ...(v.value.drawings.length > 0
                ? [
                    "update_drawings writes a text to a drawing and sorts them; a new version's drawings start without texts (list_versions has the last one's).",
                  ]
                : []),
            ],
          };
        } finally {
          await taken.done(added);
        }
      },
    }),
    defineTool({
      name: "update_drawings",
      description:
        "Write what the customer reads to a version's drawings (Markdown) and change their order; only what is given changes. Each version has drawings of its own.",
      input: drawingsPatchSchema.extend({ version_id: z.string().min(1).describe("The version's id (list_versions).") }),
      output: z.object({ drawings: z.array(drawingSchema) }),
      annotations: WRITE,
      handle: async ({ version_id, ...patch }) => {
        const d = updateDrawings(rt, version_id, patch);
        if (!d.ok) return refused(d);
        return { drawings: d.value, guidance: ["Changed; the customer sees it on their next visit, the text under the drawing, also when enlarged."] };
      },
    }),
    defineTool({
      name: "download_version",
      description: "A short-lived link to a version's 3MF as it was uploaded, to fetch it from a shell; its bytes never pass through the conversation.",
      input: z.object({ version_id: z.string().min(1).describe("The version's id (list_versions).") }),
      output: downloadSchema,
      annotations: READ,
      handle: async ({ version_id }) => {
        const d = versionDownload(rt, version_id);
        if (!d.ok) return refused(d);
        return {
          ...downloadJson(d.value),
          guidance: [
            `Fetch it with curl -fL -o <file> "<url>"; the link works until ${d.value.expiresAt}, for whoever has it, so don't pass it on. filename is what to call the file.`,
          ],
        };
      },
    }),
    defineTool({
      name: "delete_version",
      description:
        "Delete one version of a model for good, with its 3MF, picture, drawings, figures and feedback; it can't be undone. Ask the person first. The customer then sees the newest of the rest.",
      input: z.object({ version_id: z.string().min(1).describe("The version's id (list_versions).") }),
      output: deletedVersionSchema,
      annotations: DELETE,
      handle: async ({ version_id }) => {
        const d = deleteVersion(rt, version_id);
        if (!d.ok) return refused(d);
        const left = listVersions(rt, d.value.modelId);
        return {
          ...deletedVersion(d.value),
          guidance: [
            left.ok && left.value.length > 0
              ? `Deleted; the customer now sees version ${left.value[0]!.number}. The number ${d.value.number} is not used again.`
              : "Deleted; it was the only version, so the customer doesn't see the model until one is uploaded.",
          ],
        };
      },
    }),
    defineTool({
      name: "reread_facts",
      description:
        "Read a version's 3MF again for its parts and filament colours (done at upload and at start; needed only after preview's 3MF reader changed, or when a customer's page lists the parts wrongly).",
      input: z.object({ version_id: z.string().min(1).describe("The version's id (list_versions).") }),
      output: factsReadSchema,
      annotations: WRITE,
      handle: async ({ version_id }) => {
        const r = rereadFacts(rt, version_id);
        if (!r.ok) return refused(r);
        return { ...r.value, guidance: [`The version has ${r.value.parts} parts now; the customer's page lists them on its next load.`] };
      },
    }),
    defineTool({
      name: "reslice_version",
      description:
        "Ask the slicing service again for a version's print figures (time, weight, grams per filament) when its slicing failed (list_versions' slicing_error). Only for a 3MF without Bambu Studio's own figures, on an instance with a slicer.",
      input: z.object({ version_id: z.string().min(1).describe("The version's id (list_versions).") }),
      output: sliceSchema,
      annotations: WRITE,
      handle: async ({ version_id }) => {
        const r = resliceVersion(rt, version_id);
        if (!r.ok) return refused(r);
        return {
          ...r.value,
          guidance: ["Back in line for the slicer; the customer's page says it is being worked out until it answers (usually within minutes)."],
        };
      },
    }),
    // Filaments
    defineTool({
      name: "list_filaments",
      description:
        "The operator's filaments in picker order: what a customer can pick for each part of a model and send back as a colour wish. Each has a name, material, colour (#rrggbb) and whether it is offered.",
      input: z.object({ available: z.boolean().optional().describe("true: only those offered; false: only those kept but not offered.") }),
      output: z.object({ filaments: z.array(filamentSchema) }),
      annotations: READ,
      handle: async ({ available }) => {
        const list = listFilaments(rt, { available });
        return {
          filaments: list.map(filamentJson),
          guidance: [
            list.length === 0 && available === undefined
              ? "No filaments yet: the customer's page shows no pickers, only the comment. create_filament adds the first."
              : `The customer's pickers offer the available ones in this order (${list.filter((f) => f.available).length} of these).`,
          ],
        };
      },
    }),
    defineTool({
      name: "create_filament",
      description: "Add a filament to the end of the operator's list; it is offered to customers unless available is false.",
      input: filamentInputSchema,
      output: filamentSchema,
      annotations: WRITE,
      handle: async (input) => {
        const f = createFilament(rt, input as FilamentInput);
        if (!f.ok) return refused(f);
        return {
          ...filamentJson(f.value),
          guidance: [f.value.available ? "Added; customers can pick it on their next visit." : "Added, not offered (available: false)."],
        };
      },
    }),
    defineTool({
      name: "update_filament",
      description: "Change a filament; only what is given changes. available: false stops offering it without deleting it; position moves it in the picker.",
      input: filamentPatchSchema.extend({ id: z.string().min(1).describe("The filament's id (list_filaments).") }),
      output: filamentSchema,
      annotations: WRITE,
      handle: async ({ id, ...patch }) => {
        const f = updateFilament(rt, id, patch);
        if (!f.ok) return refused(f);
        return {
          ...filamentJson(f.value),
          guidance: [
            f.value.available ? "Changed; customers see it on their next visit." : "Changed; it is no longer offered to customers, and stays in the list.",
          ],
        };
      },
    }),
    defineTool({
      name: "delete_filament",
      description:
        "Delete a filament. Feedback that named it keeps its name, material and colour. To stop offering it but keep it, update_filament with available: false instead.",
      input: z.object({ id: z.string().min(1).describe("The filament's id (list_filaments).") }),
      output: z.object({ id: z.string() }),
      annotations: DELETE,
      handle: async ({ id }) => {
        const d = deleteFilament(rt, id);
        if (!d.ok) return refused(d);
        return { ...d.value, guidance: ["Deleted; customers can't pick it any more."] };
      },
    }),
    // Messages
    defineTool({
      name: "list_message_templates",
      description:
        "The operator's message templates, in the order they were made: named texts to send a customer their link with, picked and edited on the customer's page in the web app.",
      input: z.object({}),
      output: z.object({ templates: z.array(messageSchema) }),
      annotations: READ,
      handle: async () => {
        const list = listMessageTemplates(rt);
        return {
          templates: list.map(messageJson),
          guidance: [
            list.length === 0
              ? "None yet: the customer's page offers the app's own wording. create_message_template adds the first."
              : "A customer's page starts with the first one. preview itself sends nothing.",
          ],
        };
      },
    }),
    defineTool({
      name: "create_message_template",
      description: "Add a message template. In its text and subject {name} becomes the customer's first name and {link} their link.",
      input: messageInputSchema,
      output: messageSchema,
      annotations: WRITE,
      handle: async (input) => {
        const m = createMessageTemplate(rt, input as MessageInput);
        if (!m.ok) return refused(m);
        return {
          ...messageJson(m.value),
          guidance: [
            m.value.text.includes("{link}")
              ? "It can be picked on every customer's page now."
              : "It can be picked now; its text has no {link}, so the customer's link isn't in it.",
          ],
        };
      },
    }),
    defineTool({
      name: "update_message_template",
      description: "Change a message template; only what is given changes.",
      input: messagePatchSchema.extend({ id: z.string().min(1).describe("The template's id (list_message_templates).") }),
      output: messageSchema,
      annotations: WRITE,
      handle: async ({ id, ...patch }) => {
        const m = updateMessageTemplate(rt, id, patch);
        if (!m.ok) return refused(m);
        return { ...messageJson(m.value), guidance: ["Changed; messages already sent are as they were."] };
      },
    }),
    defineTool({
      name: "delete_message_template",
      description: "Delete a message template; its text is lost.",
      input: z.object({ id: z.string().min(1).describe("The template's id (list_message_templates).") }),
      output: z.object({ id: z.string() }),
      annotations: DELETE,
      handle: async ({ id }) => {
        const d = deleteMessageTemplate(rt, id);
        if (!d.ok) return refused(d);
        return { ...d.value, guidance: ["Deleted; with none left, the customer's page offers the app's own wording."] };
      },
    }),
    // Feedback
    defineTool({
      name: "list_feedback",
      description:
        "Customers' feedback on their models' versions, newest first: a comment and colour wishes (a filament per part). Filter by customer, model or unseen.",
      input: feedbackFilterSchema,
      output: z.object({ feedback: z.array(feedbackSchema) }),
      annotations: READ,
      handle: async (filter) => {
        const list = listFeedback(rt, filter);
        const unseen = list.filter((f) => !f.seenAt).length;
        return {
          feedback: list.map((f) => feedbackJson(rt.config.publicUrl, f)),
          guidance: [
            list.length === 0
              ? "No feedback here."
              : unseen > 0
                ? `${unseen} not seen yet; mark_feedback_seen marks them once dealt with (opening the model in the web app does too).`
                : "All seen.",
          ],
        };
      },
    }),
    defineTool({
      name: "mark_feedback_seen",
      description: "Mark feedback as seen, as opening its model in the web app does; already seen stays as it was.",
      input: markSeenSchema,
      output: z.object({ marked: z.number() }),
      annotations: WRITE,
      handle: async ({ ids }) => {
        const r = markFeedbackSeen(rt, ids);
        if (!r.ok) return refused(r);
        return { ...r.value, guidance: [`${r.value.marked} marked seen; the web app's start page counts only the rest.`] };
      },
    }),
    // Tokens
    defineTool({
      name: "create_api_token",
      description:
        "Make an API token for scripts (a workshop's upload uses a `read+write` one). The token is in this result once and never again. Ask the person for its name, scope and lifetime first.",
      input: tokenInputSchema,
      output: newTokenSchema,
      annotations: WRITE,
      handle: async (input, who) => {
        const made = await createApiToken(await rt.auth(), who.person, input);
        if ("error" in made) return refuse(made.error);
        return {
          ...made,
          guidance: [
            "Hand the token to the person once, to keep in their password manager; never repeat it afterwards, and don't put it anywhere else (no files, no notes).",
            `list_api_tokens shows it by its start, "${made.start}"; revoke_api_token takes it back.`,
          ],
        };
      },
    }),
    defineTool({
      name: "list_api_tokens",
      description: "List the caller's API tokens, newest first: names, scopes, starts and dates, never the tokens themselves.",
      input: z.object({}),
      output: z.object({ tokens: z.array(tokenSchema) }),
      annotations: READ,
      handle: async (_, who) => {
        const tokens = await listApiTokens(await rt.auth(), who.person);
        return {
          tokens,
          guidance: [
            tokens.length === 0 ? "No API tokens; create_api_token makes one." : "A token can't be shown again; revoke_api_token takes one back by its id.",
          ],
        };
      },
    }),
    defineTool({
      name: "revoke_api_token",
      description: "Revoke one of the caller's API tokens by its id (list_api_tokens); scripts using it are refused from then on.",
      input: z.object({ id: z.string().min(1).describe("The token's id.") }),
      output: z.object({ revoked: z.string().describe("The revoked token's id.") }),
      annotations: DELETE,
      handle: async ({ id }, who) => {
        const r = await revokeApiToken(await rt.auth(), who.person, id);
        if (!r.ok) return refuse(r.error);
        return { revoked: id, guidance: ["Revoked: whatever used it now gets 401. If a script still needs access, it needs a new token."] };
      },
    }),
  ];
}

// One context per runtime: the kit keeps one MCP handler per context object, and the route asks for it once.
const contexts = new WeakMap<Runtime, Promise<McpContext>>();

/** /mcp's context for `rt`: its sign-in, the tools, the server's instructions and the log a tool that throws is logged to. */
export function mcpContext(rt: Runtime): Promise<McpContext> {
  let ctx = contexts.get(rt);
  if (!ctx) {
    ctx = (async () => ({
      auth: await rt.auth(),
      signIn: rt.signIn,
      tools: mcpTools(rt),
      serverInfo: SERVER_INFO,
      instructions: MCP_INSTRUCTIONS,
      log: (line: string) => rt.log.error(line),
    }))();
    contexts.set(rt, ctx);
    ctx.catch(() => contexts.delete(rt));
  }
  return ctx;
}
