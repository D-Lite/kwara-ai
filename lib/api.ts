import { z } from "zod";
import { store } from "./store";

export interface Bindings {
  DB: D1Database;
  HOST_PIN?: string;
}

const clientSchema = z.uuid();
const questionSchema = z.object({
  text: z.string().trim().min(5).max(280),
  author: z.string().trim().max(40).optional(),
});
const pollSchema = z.object({
  question: z.string().trim().min(5).max(200),
  options: z.array(z.string().trim().min(1).max(100)).min(2).max(5),
  open: z.boolean().optional(),
}).refine(({ options }) => new Set(options.map((label) => label.toLowerCase())).size === options.length,
  { message: "Poll options must be distinct." });
const voteSchema = z.object({ optionId: z.string().min(1).max(100) });
const openSchema = z.object({ open: z.boolean() });
const moderationSchema = z.object({ pinned: z.boolean().optional(), answered: z.boolean().optional() })
  .refine(({ pinned, answered }) => pinned !== undefined || answered !== undefined);

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function error(message: string, status: number) {
  return json({ error: message }, status);
}

function clientId(request: Request) {
  const header = request.headers.get("x-client-id");
  const cookie = request.headers.get("cookie")?.match(/(?:^|;\s*)summit_client_id=([^;]*)/)?.[1];
  const parsed = clientSchema.safeParse(header ?? cookie);
  return parsed.success ? parsed.data.toLowerCase() : "";
}

async function parse<T>(request: Request, schema: z.ZodType<T>) {
  return schema.safeParse(await request.json().catch(() => null));
}

function exists(found: boolean) {
  return found ? json({ ok: true }) : error("This item no longer exists.", 404);
}

export function api(env: Bindings) {
  const db = store(env.DB);

  function host(handler: (request: Request, id: string) => Promise<Response>) {
    return async (request: Request, id = "") => {
      const pin = request.headers.get("x-host-pin");
      if (!env.HOST_PIN || pin !== env.HOST_PIN) return error("Enter a valid host PIN.", 401);
      return handler(request, id);
    };
  }

  function attendee(handler: (request: Request, id: string, client: string) => Promise<Response>) {
    return async (request: Request, id = "") => {
      const client = clientId(request);
      if (!client) return error("Your attendee session is missing. Refresh and try again.", 400);
      return handler(request, id, client);
    };
  }

  return {
    state: async (request: Request) => json(await db.state(clientId(request))),
    ask: attendee(async (request, _, client) => {
      const body = await parse(request, questionSchema);
      if (!body.success) return error("Use 5–280 characters for your question and up to 40 for your name.", 400);
      const id = await db.ask(body.data.text, body.data.author || "Anonymous", client);
      return id ? json({ id }, 201) : error("You can submit up to three questions per minute. Try again shortly.", 429);
    }),
    upvote: attendee(async (_, id, client) => exists(await db.toggleUpvote(id, client))),
    vote: attendee(async (request, id, client) => {
      const body = await parse(request, voteSchema);
      if (!body.success) return error("Choose a valid poll option.", 400);
      const status = await db.vote(id, body.data.optionId, client);
      if (status === 201) return json({ ok: true }, status);
      return error(status === 409 ? "You already voted in this poll." : "This poll or option is no longer available.", status);
    }),
    hostState: host(async () => json(await db.hostState())),
    createPoll: host(async (request) => {
      const body = await parse(request, pollSchema);
      if (!body.success) return error("Use 5–200 characters for your prompt and 2–5 distinct options of up to 100 characters.", 400);
      const id = await db.createPoll(body.data.question, body.data.options, body.data.open ?? false);
      return json({ id }, 201);
    }),
    setPoll: host(async (request, id) => {
      const body = await parse(request, openSchema);
      if (!body.success) return error("Choose whether to open or close the poll.", 400);
      return exists(await db.setPoll(id, body.data.open));
    }),
    moderate: host(async (request, id) => {
      const body = await parse(request, moderationSchema);
      if (!body.success) return error("Choose a moderation action.", 400);
      return exists(await db.moderate(id, body.data));
    }),
    deleteQuestion: host(async (_, id) => exists(await db.deleteQuestion(id))),
    deletePoll: host(async (_, id) => exists(await db.deletePoll(id))),
  };
}
