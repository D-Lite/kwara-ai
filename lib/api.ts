import { z } from "zod";
import { store } from "./store";

export interface Bindings {
  DB: D1Database;
}

const clientSchema = z.uuid();
const questionSchema = z.object({
  text: z.string().trim().min(5).max(280),
  author: z.string().trim().max(40).optional(),
});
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
  };
}
