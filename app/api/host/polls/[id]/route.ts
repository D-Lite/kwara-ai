import { env } from "cloudflare:workers";
import { api, type Bindings } from "../../../../../lib/api";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(env as unknown as Bindings).setPoll(request, (await context.params).id);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(env as unknown as Bindings).deletePoll(request, (await context.params).id);
}
