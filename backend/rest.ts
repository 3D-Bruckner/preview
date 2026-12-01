// The REST API under /api/v1: next-app-kit/rest's table of operations, the API's one source (the route, openapi.json and its test are
// built from it). Each operation calls the same domain functions as the MCP tool it mirrors (conventions: architecture/mcp-first) and
// names it, or says why none. A domain refusal answers by its reason: not found 404, invalid 400, conflict 409. A read token may only GET
// (the kit refuses the rest with 403).
import { answer } from "next-app-kit/outcome";
import { fail, openApiDocument, type OpenApiInfo, type Op } from "next-app-kit/rest";
import { createApiToken, listApiTokens, revokeApiToken, type RestCaller } from "next-app-kit/tokens";
import * as z from "zod";
import { API_TOKEN_PREFIX } from "./accounts";
import {
  createCustomer,
  deleteCustomer,
  getCustomer,
  listCustomers,
  renewLink,
  revokeLink,
  setLinkName,
  updateCustomer,
  type Customer,
  type Language,
} from "./customers";
import { rereadFacts } from "./facts";
import { listFeedback, markFeedbackSeen } from "./feedback";
import { createFilament, deleteFilament, listFilaments, updateFilament, type FilamentInput } from "./filaments";
import { deleteVersion, versionDownload } from "./files";
import { createMessageTemplate, deleteMessageTemplate, listMessageTemplates, updateMessageTemplate, type MessageInput } from "./messages";
import { updateDrawings } from "./drawings";
import { createModel, deleteModel, listModels, orderModels, renameCategory, updateModel } from "./models";
import type { Runtime } from "./runtime";
import {
  customerInputSchema,
  customerJson,
  customerPatchSchema,
  customerSchema,
  factsReadSchema,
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

/** The server the committed openapi.json names: a placeholder, since every instance serves its own at <PUBLIC_URL>/api/v1/openapi.json. */
export const EXAMPLE_URL = "https://preview.example.com";

export const OPEN_API: OpenApiInfo = {
  title: "Preview API",
  version: "1",
  description:
    "Customers, their 3D models and the models' versions, shown view-only behind a link per customer. Every operation mirrors an MCP tool of /mcp, named in its description.",
  tags: [
    { name: "Customers", description: "Who the models are for, and the link each opens their page by." },
    { name: "Models", description: "What a customer is shown, and its versions." },
    { name: "Filaments", description: "The operator's filaments: what a customer can pick for each part, and send back as a colour wish." },
    { name: "Messages", description: "The texts the operator sends a customer their link with." },
    { name: "Feedback", description: "What customers sent back on a version: a comment and colour wishes." },
    { name: "Tokens", description: "The caller's own API tokens." },
  ],
  bearer: `An API token (\`${API_TOKEN_PREFIX}…\`, made in the web app or with create_api_token; a \`read\` token may only GET), or an OAuth access token from this instance issued for this API (\`resource=<base>/api/v1\`). A token for /mcp is refused here.`,
};

const customerBody = (ctx: Runtime) => (c: Customer) => customerJson(ctx.config.publicUrl, c);

const CUSTOMER_ID = { id: "The customer's id" };
const MODEL_ID = { id: "The model's id" };
const MESSAGE_ID = { id: "The template's id" };
const FILAMENT_ID = { id: "The filament's id" };

/**
 * Whether the caller came with an API token (the kit's `kind`). An API token may not make or revoke tokens, so a leaked one can't mint
 * more or lock its owner's other tokens out; a person signed in through OAuth (Claude) still may.
 */
const byApiToken = (caller: RestCaller): boolean => caller.kind === "token";
const NO_TOKENS_BY_TOKEN = "An API token can't make or revoke API tokens; use the web app or a client signed in through OAuth.";

export const REST_OPS: Op<Runtime>[] = [
  // Customers
  {
    method: "GET",
    path: "/customers",
    operationId: "listCustomers",
    tool: "list_customers",
    summary: "List the customers by name, each with their link",
    tag: "Customers",
    ok: { status: 200, description: "The customers", schema: z.object({ customers: z.array(customerSchema) }) },
    errors: [401],
    handle: ({ ctx }) => ({ status: 200, body: { customers: listCustomers(ctx).map((c) => customerJson(ctx.config.publicUrl, c)) } }),
  },
  {
    method: "POST",
    path: "/customers",
    operationId: "createCustomer",
    tool: "create_customer",
    summary: "Add a customer and make their link",
    tag: "Customers",
    body: customerInputSchema,
    ok: { status: 201, description: "The new customer", schema: customerSchema },
    errors: [400, 401, 403],
    handle: ({ ctx, body }) => answer(createCustomer(ctx, body as { name: string; note?: string; language?: Language }), 201, customerBody(ctx)),
  },
  {
    method: "GET",
    path: "/customers/{id}",
    operationId: "getCustomer",
    tool: "get_customer",
    summary: "One customer with their link (null when revoked)",
    tag: "Customers",
    params: CUSTOMER_ID,
    ok: { status: 200, description: "The customer", schema: customerSchema },
    errors: [401, 404],
    handle: ({ ctx, params }) => answer(getCustomer(ctx, params.id!), 200, customerBody(ctx)),
  },
  {
    method: "DELETE",
    path: "/customers/{id}",
    operationId: "deleteCustomer",
    tool: "delete_customer",
    summary: "Delete a customer for good, with their link, models, versions, files and feedback",
    tag: "Customers",
    params: CUSTOMER_ID,
    ok: { status: 200, description: "Who was deleted, and with how many models", schema: z.object({ id: z.string(), models: z.number().int() }) },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(deleteCustomer(ctx, params.id!), 200, (d) => d),
  },
  {
    method: "PATCH",
    path: "/customers/{id}",
    operationId: "updateCustomer",
    tool: "update_customer",
    summary: "Change a customer's name, note or language; only what is given changes",
    tag: "Customers",
    params: CUSTOMER_ID,
    body: customerPatchSchema,
    ok: { status: 200, description: "The customer", schema: customerSchema },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params, body }) =>
      answer(updateCustomer(ctx, params.id!, body as { name?: string; note?: string; language?: Language }), 200, customerBody(ctx)),
  },
  {
    method: "POST",
    path: "/customers/{id}/link",
    operationId: "renewLink",
    tool: "renew_link",
    summary: "Give the customer a new link; the old one stops working",
    tag: "Customers",
    params: CUSTOMER_ID,
    ok: { status: 200, description: "The customer with the new link", schema: customerSchema },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(renewLink(ctx, params.id!), 200, customerBody(ctx)),
  },
  {
    method: "PATCH",
    path: "/customers/{id}/link",
    operationId: "setLinkName",
    tool: "set_link_name",
    summary: "Give the customer an address of your choice in place of their link; the old one stops working, and the new one can be guessed",
    tag: "Customers",
    params: CUSTOMER_ID,
    body: linkNameSchema,
    ok: { status: 200, description: "The customer, with the new link", schema: customerSchema },
    errors: [400, 401, 403, 404, 409],
    handle: ({ ctx, params, body }) => answer(setLinkName(ctx, params.id!, (body as { name: string }).name), 200, customerBody(ctx)),
  },
  {
    method: "DELETE",
    path: "/customers/{id}/link",
    operationId: "revokeLink",
    tool: "revoke_link",
    summary: "Take the customer's link away; nothing opens their page until it is renewed",
    tag: "Customers",
    params: CUSTOMER_ID,
    ok: { status: 200, description: "The customer without a link", schema: customerSchema },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(revokeLink(ctx, params.id!), 200, customerBody(ctx)),
  },
  // Models
  {
    method: "GET",
    path: "/models",
    operationId: "listModels",
    tool: "list_models",
    summary: "List models: all, newest first, or one customer's (?customer=<id>), in the order their page shows",
    tag: "Models",
    query: z.object({ customer: z.string().min(1).optional().describe("Only this customer's models.") }),
    ok: { status: 200, description: "The models", schema: z.object({ models: z.array(modelSchema) }) },
    errors: [401],
    handle: ({ ctx, query }) => ({
      status: 200,
      body: { models: listModels(ctx, { customerId: query.customer as string | undefined }).map((m) => modelOf(ctx, m)) },
    }),
  },
  {
    method: "POST",
    path: "/models",
    operationId: "createModel",
    tool: "create_model",
    summary: "Add a model for a customer",
    tag: "Models",
    body: modelInputSchema,
    ok: { status: 201, description: "The new model", schema: modelSchema },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, body }) =>
      answer(createModel(ctx, body as { customerId: string; title: string; description?: string; category?: string }), 201, (m) => modelOf(ctx, m)),
  },
  {
    method: "PATCH",
    path: "/models/{id}",
    operationId: "updateModel",
    tool: "update_model",
    summary: "Change a model's title, description or category; only what is given changes",
    tag: "Models",
    params: MODEL_ID,
    body: modelPatchSchema,
    ok: { status: 200, description: "The model", schema: modelSchema },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params, body }) =>
      answer(updateModel(ctx, params.id!, body as { title?: string; description?: string; category?: string }), 200, (m) => modelOf(ctx, m)),
  },
  {
    method: "PUT",
    path: "/customers/{id}/models/order",
    operationId: "orderModels",
    tool: "order_models",
    summary: "Put a customer's models in the order their page shows; those left out follow as they were",
    tag: "Models",
    params: CUSTOMER_ID,
    body: modelOrderSchema,
    ok: { status: 200, description: "The customer's models in their new order", schema: z.object({ models: z.array(modelSchema) }) },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params, body }) =>
      answer(orderModels(ctx, params.id!, (body as { ids: string[] }).ids), 200, (list) => ({ models: list.map((m) => modelOf(ctx, m)) })),
  },
  {
    method: "POST",
    path: "/customers/{id}/categories/rename",
    operationId: "renameCategory",
    tool: "rename_category",
    summary: "Rename a category on all of a customer's models; another one's name joins the two, an empty one removes it",
    tag: "Models",
    params: CUSTOMER_ID,
    body: categoryRenameSchema,
    ok: { status: 200, description: "The models it changed", schema: z.object({ models: z.array(modelSchema) }) },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params, body }) =>
      answer(renameCategory(ctx, params.id!, body as { from: string; to: string }), 200, (list) => ({ models: list.map((m) => modelOf(ctx, m)) })),
  },
  {
    method: "DELETE",
    path: "/models/{id}",
    operationId: "deleteModel",
    tool: "delete_model",
    summary: "Delete a model for good, with its versions, files and feedback; the customer stays",
    tag: "Models",
    params: MODEL_ID,
    ok: { status: 200, description: "Which was deleted, and with how many versions", schema: deletedModelSchema },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(deleteModel(ctx, params.id!), 200, deletedModel),
  },
  {
    method: "GET",
    path: "/models/{id}/versions",
    operationId: "listVersions",
    tool: "list_versions",
    summary: "A model's versions, newest first. A version is uploaded with POST /api/models/{id}/versions (multipart; not part of this API)",
    tag: "Models",
    params: MODEL_ID,
    ok: { status: 200, description: "The versions", schema: z.object({ versions: z.array(versionSchema) }) },
    errors: [401, 404],
    handle: ({ ctx, params }) => answer(listVersions(ctx, params.id!), 200, (v) => ({ versions: v.map(versionJson) })),
  },
  {
    method: "GET",
    path: "/versions/{id}/download",
    operationId: "downloadVersion",
    tool: "download_version",
    summary: "A short-lived link to the version's 3MF, which works without signing in",
    tag: "Models",
    params: { id: "The version's id" },
    ok: { status: 200, description: "The link, until when it works, and the file's name and size", schema: downloadSchema },
    errors: [401, 404],
    handle: ({ ctx, params }) => answer(versionDownload(ctx, params.id!), 200, downloadJson),
  },
  {
    method: "PATCH",
    path: "/versions/{id}/drawings",
    operationId: "updateDrawings",
    tool: "update_drawings",
    summary: "Change the texts and the order of a version's drawings; only what is given changes",
    tag: "Models",
    params: { id: "The version's id" },
    body: drawingsPatchSchema,
    ok: { status: 200, description: "The version's drawings in their order", schema: z.object({ drawings: z.array(drawingSchema) }) },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params, body }) =>
      answer(updateDrawings(ctx, params.id!, body as { order?: string[]; texts?: { id: string; text: string }[] }), 200, (drawings) => ({ drawings })),
  },
  {
    method: "DELETE",
    path: "/versions/{id}",
    operationId: "deleteVersion",
    tool: "delete_version",
    summary: "Delete a version for good, with its files, figures and feedback; its number is not used again",
    tag: "Models",
    params: { id: "The version's id" },
    ok: { status: 200, description: "Which was deleted", schema: deletedVersionSchema },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(deleteVersion(ctx, params.id!), 200, deletedVersion),
  },
  {
    method: "POST",
    path: "/versions/{id}/facts",
    operationId: "rereadFacts",
    tool: "reread_facts",
    summary: "Read the version's 3MF again for its parts and filament colours",
    tag: "Models",
    params: { id: "The version's id" },
    ok: { status: 200, description: "What was read", schema: factsReadSchema },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params }) => answer(rereadFacts(ctx, params.id!), 200, (v) => v),
  },
  {
    method: "POST",
    path: "/versions/{id}/slice",
    operationId: "resliceVersion",
    tool: "reslice_version",
    summary: "Ask the slicing service again for the version's print figures",
    tag: "Models",
    params: { id: "The version's id" },
    ok: { status: 200, description: "Back in line for the slicer", schema: sliceSchema },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params }) => answer(resliceVersion(ctx, params.id!), 200, (v) => v),
  },
  // Filaments
  {
    method: "GET",
    path: "/filaments",
    operationId: "listFilaments",
    tool: "list_filaments",
    summary: "The operator's filaments in picker order, all or only those offered (?available=true) or not (false)",
    tag: "Filaments",
    query: z.object({ available: z.enum(["true", "false"]).optional().describe("true: only those offered; false: only those not.") }),
    ok: { status: 200, description: "The filaments", schema: z.object({ filaments: z.array(filamentSchema) }) },
    errors: [400, 401],
    handle: ({ ctx, query }) => ({
      status: 200,
      body: { filaments: listFilaments(ctx, { available: query.available === undefined ? undefined : query.available === "true" }).map(filamentJson) },
    }),
  },
  {
    method: "POST",
    path: "/filaments",
    operationId: "createFilament",
    tool: "create_filament",
    summary: "Add a filament to the end of the list",
    tag: "Filaments",
    body: filamentInputSchema,
    ok: { status: 201, description: "The new filament", schema: filamentSchema },
    errors: [400, 401, 403],
    handle: ({ ctx, body }) => answer(createFilament(ctx, body as FilamentInput), 201, filamentJson),
  },
  {
    method: "PATCH",
    path: "/filaments/{id}",
    operationId: "updateFilament",
    tool: "update_filament",
    summary: "Change a filament; only what is given changes",
    tag: "Filaments",
    params: FILAMENT_ID,
    body: filamentPatchSchema,
    ok: { status: 200, description: "The filament", schema: filamentSchema },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, params, body }) => answer(updateFilament(ctx, params.id!, body as Partial<FilamentInput> & { position?: number }), 200, filamentJson),
  },
  {
    method: "DELETE",
    path: "/filaments/{id}",
    operationId: "deleteFilament",
    tool: "delete_filament",
    summary: "Delete a filament; feedback that named it keeps its name, material and colour",
    tag: "Filaments",
    params: FILAMENT_ID,
    ok: { status: 200, description: "Which was deleted", schema: z.object({ id: z.string() }) },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(deleteFilament(ctx, params.id!), 200, (d) => d),
  },
  // Messages
  {
    method: "GET",
    path: "/message-templates",
    operationId: "listMessageTemplates",
    tool: "list_message_templates",
    summary: "The operator's message templates, in the order they were made",
    tag: "Messages",
    ok: { status: 200, description: "The templates", schema: z.object({ templates: z.array(messageSchema) }) },
    errors: [401],
    handle: ({ ctx }) => ({ status: 200, body: { templates: listMessageTemplates(ctx).map(messageJson) } }),
  },
  {
    method: "POST",
    path: "/message-templates",
    operationId: "createMessageTemplate",
    tool: "create_message_template",
    summary: "Add a message template",
    tag: "Messages",
    body: messageInputSchema,
    ok: { status: 201, description: "The new template", schema: messageSchema },
    errors: [400, 401, 403, 409],
    handle: ({ ctx, body }) => answer(createMessageTemplate(ctx, body as MessageInput), 201, messageJson),
  },
  {
    method: "PATCH",
    path: "/message-templates/{id}",
    operationId: "updateMessageTemplate",
    tool: "update_message_template",
    summary: "Change a message template; only what is given changes",
    tag: "Messages",
    params: MESSAGE_ID,
    body: messagePatchSchema,
    ok: { status: 200, description: "The template", schema: messageSchema },
    errors: [400, 401, 403, 404, 409],
    handle: ({ ctx, params, body }) => answer(updateMessageTemplate(ctx, params.id!, body as Partial<MessageInput>), 200, messageJson),
  },
  {
    method: "DELETE",
    path: "/message-templates/{id}",
    operationId: "deleteMessageTemplate",
    tool: "delete_message_template",
    summary: "Delete a message template",
    tag: "Messages",
    params: MESSAGE_ID,
    ok: { status: 200, description: "Which was deleted", schema: z.object({ id: z.string() }) },
    errors: [401, 403, 404],
    handle: ({ ctx, params }) => answer(deleteMessageTemplate(ctx, params.id!), 200, (d) => d),
  },
  // Feedback
  {
    method: "GET",
    path: "/feedback",
    operationId: "listFeedback",
    tool: "list_feedback",
    summary: "Customers' feedback, newest first; filter by ?customer=, ?model= and ?unseen=true",
    tag: "Feedback",
    query: z.object({
      customer: z.string().min(1).optional().describe("Only this customer's."),
      model: z.string().min(1).optional().describe("Only on this model's versions."),
      unseen: z.enum(["true", "false"]).optional().describe("true: only what hasn't been seen."),
    }),
    ok: { status: 200, description: "The feedback", schema: z.object({ feedback: z.array(feedbackSchema) }) },
    errors: [400, 401],
    handle: ({ ctx, query }) => ({
      status: 200,
      body: {
        feedback: listFeedback(ctx, {
          customerId: query.customer as string | undefined,
          modelId: query.model as string | undefined,
          unseen: query.unseen === "true",
        }).map((f) => feedbackJson(ctx.config.publicUrl, f)),
      },
    }),
  },
  {
    method: "POST",
    path: "/feedback/seen",
    operationId: "markFeedbackSeen",
    tool: "mark_feedback_seen",
    summary: "Mark feedback as seen; already seen stays as it was",
    tag: "Feedback",
    body: markSeenSchema,
    ok: { status: 200, description: "How many were marked", schema: z.object({ marked: z.number() }) },
    errors: [400, 401, 403, 404],
    handle: ({ ctx, body }) => answer(markFeedbackSeen(ctx, (body as { ids: string[] }).ids), 200, (r) => r),
  },
  // Tokens
  {
    method: "GET",
    path: "/tokens",
    operationId: "listApiTokens",
    tool: "list_api_tokens",
    summary: "List the caller's API tokens, newest first (never the tokens themselves)",
    tag: "Tokens",
    ok: { status: 200, description: "The tokens", schema: z.object({ tokens: z.array(tokenSchema) }) },
    errors: [401],
    handle: async ({ ctx, caller }) => ({ status: 200, body: { tokens: await listApiTokens(await ctx.auth(), caller.person) } }),
  },
  {
    method: "POST",
    path: "/tokens",
    operationId: "createApiToken",
    tool: "create_api_token",
    summary: "Make an API token for the caller; the token is in this answer once and never again. Not with an API token (403)",
    tag: "Tokens",
    body: tokenInputSchema,
    ok: { status: 201, description: "The new token", schema: newTokenSchema },
    errors: [400, 401, 403],
    handle: async ({ ctx, caller, body }) => {
      if (byApiToken(caller)) return fail(403, NO_TOKENS_BY_TOKEN);
      const made = await createApiToken(await ctx.auth(), caller.person, body as z.infer<typeof tokenInputSchema>);
      return "error" in made ? fail(400, made.error) : { status: 201, body: made };
    },
  },
  {
    method: "DELETE",
    path: "/tokens/{id}",
    operationId: "revokeApiToken",
    tool: "revoke_api_token",
    summary: "Revoke one of the caller's API tokens. Not with an API token (403)",
    tag: "Tokens",
    params: { id: "The token's id" },
    ok: { status: 204, description: "Revoked" },
    errors: [401, 403, 404],
    handle: async ({ ctx, caller, params }) => {
      if (byApiToken(caller)) return fail(403, NO_TOKENS_BY_TOKEN);
      const r = await revokeApiToken(await ctx.auth(), caller.person, params.id!);
      return r.ok ? { status: 204 } : fail(404, r.error);
    },
  },
];

/** openapi.json as committed: the table's document, its server a placeholder (scripts/generate-openapi.mjs writes it). */
export const openApiFile = (): Record<string, unknown> => openApiDocument(REST_OPS, { ...OPEN_API, serverUrl: `${EXAMPLE_URL}/api/v1` });
