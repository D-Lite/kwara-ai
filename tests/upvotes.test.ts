import { readFile } from "node:fs/promises";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { expect, test } from "vitest";
import { api } from "../lib/api";
import type { SummitState } from "../lib/model";

test("the same attendee's second tap removes their upvote", async () => {
  const runtime = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: "export default { fetch() { return new Response('ok') } }",
    d1Databases: ["DB"],
  }));
  try {
    const db = await runtime.getD1Database("DB");
    const migration = await readFile(new URL("../migrations/0001_initial.sql", import.meta.url), "utf8");
    await db.batch(migration.split(";").map((sql) => sql.trim()).filter(Boolean).map((sql) => db.prepare(sql)));
    const handlers = api({ DB: db as unknown as D1Database });
    const client = crypto.randomUUID();
    const headers = { "x-client-id": client };
    const post = (body?: object) => new Request("http://localhost/api", {
      method: "POST", headers, body: body && JSON.stringify(body),
    });
    const created = await handlers.ask(post({ text: "How do upvotes work?" }));
    expect(created.status).toBe(201);
    const { id } = await created.json() as { id: string };
    expect((await handlers.upvote(post(), id)).status).toBe(200);
    const first: SummitState = await (await handlers.state(new Request("http://localhost/api", { headers }))).json();
    expect(first.questions[0].upvotes).toBe(1);

    await handlers.upvote(post(), id);
    const second: SummitState = await (await handlers.state(new Request("http://localhost/api", { headers }))).json();
    expect(second.questions[0].upvotes).toBe(0);
    expect(second.upvotedQuestionIds).toEqual([]);
  } finally {
    await runtime.dispose();
  }
});
