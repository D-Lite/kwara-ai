import { env } from "cloudflare:workers";
import { api, type Bindings } from "../../../../../lib/api";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(env as unknown as Bindings).upvote(request, (await context.params).id);
}
