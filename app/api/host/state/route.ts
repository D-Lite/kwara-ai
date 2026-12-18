import { env } from "cloudflare:workers";
import { api, type Bindings } from "../../../../lib/api";

export async function GET(request: Request) {
  return api(env as unknown as Bindings).hostState(request);
}
