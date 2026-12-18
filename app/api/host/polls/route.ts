import { env } from "cloudflare:workers";
import { api, type Bindings } from "../../../../lib/api";

export async function POST(request: Request) {
  return api(env as unknown as Bindings).createPoll(request);
}
