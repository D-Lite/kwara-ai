import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, test } from "vitest";
import { api } from "../lib/api";
import { percentages, type SummitState } from "../lib/model";

let runtime: Miniflare;
let handlers: ReturnType<typeof api>;
const pin = "test-host-pin";

beforeAll(async () => {
  runtime = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: "export default { fetch() { return new Response('ok') } }",
    d1Databases: ["DB"],
  }));
  const db = await runtime.getD1Database("DB");
  const migration = await readFile(new URL("../migrations/0001_initial.sql", import.meta.url), "utf8");
  await db.batch(migration.split(";").map((sql) => sql.trim()).filter(Boolean).map((sql) => db.prepare(sql)));
  handlers = api({ DB: db as unknown as D1Database, HOST_PIN: pin });
});

afterAll(() => runtime?.dispose());

function attendee(client = crypto.randomUUID(), body?: unknown, method = "POST") {
  return new Request("http://localhost/api", {
    method,
    headers: { "x-client-id": client },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function host(body?: unknown) {
  return new Request("http://localhost/api/host", {
    method: "POST",
    headers: { "x-host-pin": pin },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function state(client?: ReturnType<typeof crypto.randomUUID>): Promise<SummitState> {
  return (await handlers.state(attendee(client, undefined, "GET"))).json();
}

async function ask(text: string, client?: ReturnType<typeof crypto.randomUUID>) {
  const response = await handlers.ask(attendee(client, { text }));
  expect(response.status).toBe(201);
  return (await response.json() as { id: string }).id;
}

test("a second upvote from the same attendee toggles the count back to zero", async () => {
  const client = crypto.randomUUID();
  const id = await ask("Where can we find the slides?");
  for (const count of [1, 0]) {
    expect((await handlers.upvote(attendee(client), id)).status).toBe(200);
    const snapshot = await state(client);
    expect(snapshot.questions.find((question) => question.id === id)?.upvotes).toBe(count);
    expect(snapshot.upvotedQuestionIds.includes(id)).toBe(!!count);
  }
});

test("questions are immediately visible, trimmed, and rendered as escaped text", async () => {
  for (const text of ["", "    ", "tiny", "q".repeat(281)]) {
    expect((await handlers.ask(attendee(undefined, { text }))).status).toBe(400);
  }
  const id = await ask("  <script>example</script>  ");
  const question = (await state()).questions.find((item) => item.id === id);
  expect(question?.text).toBe("<script>example</script>");
  expect(question?.author).toBe("Anonymous");
  expect(renderToStaticMarkup(createElement("p", {}, question?.text))).toBe("<p>&lt;script&gt;example&lt;/script&gt;</p>");
});

test("percentages are defined at zero and sum to 100 otherwise", () => {
  expect(percentages([0, 0])).toEqual([0, 0]);
  expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
  expect(percentages([2, 0, 1])).toEqual([67, 0, 33]);
});

test("polls handle closed, invalid, and simultaneous duplicate votes", async () => {
  const client = crypto.randomUUID();
  const poll = await handlers.createPoll(host({ question: "Which topic next?", options: ["A", "B"] }));
  expect(poll.status).toBe(201);
  const { id } = await poll.json() as { id: string };
  const vote = (optionId: string) => handlers.vote(attendee(client, { optionId }), id);
  expect((await vote("opt_1")).status).toBe(400);
  expect((await handlers.setPoll(host({ open: true }), id)).status).toBe(200);
  expect((await vote("absent")).status).toBe(400);
  const responses = await Promise.all([vote("opt_1"), vote("opt_2")]);
  expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  const snapshot = await state(client);
  expect(snapshot.activePoll?.options.reduce((sum, option) => sum + option.votes, 0)).toBe(1);
  expect(snapshot.votedPollOptions[id]).toMatch(/^opt_[12]$/);

  const next = await handlers.createPoll(host({ question: "Another question?", options: ["A", "B"], open: true }));
  const nextId = (await next.json() as { id: string }).id;
  expect((await state()).activePoll?.id).toBe(nextId);
  expect((await handlers.setPoll(host({ open: true }), "missing")).status).toBe(404);
  expect((await state()).activePoll?.id).toBe(nextId);
  expect((await handlers.deletePoll(host(), nextId)).status).toBe(200);
  expect((await state()).activePoll).toBeNull();
});

test("all host handlers reject missing and incorrect PINs", async () => {
  const routes = [handlers.hostState, handlers.createPoll, handlers.setPoll, handlers.moderate,
    handlers.deleteQuestion, handlers.deletePoll];
  for (const route of routes) {
    for (const headers of [undefined, { "x-host-pin": "wrong" }]) {
      expect((await route(new Request("http://localhost/api/host", { headers }), "any")).status).toBe(401);
    }
  }
});

test("four concurrent submissions from one attendee cause exactly one rate limit response", async () => {
  const client = crypto.randomUUID();
  const results = await Promise.all(Array.from({ length: 4 }, (_, i) =>
    handlers.ask(attendee(client, { text: `Question number ${i}` }))));
  expect(results.map(({ status }) => status).sort()).toEqual([201, 201, 201, 429]);
});

test("host moderation updates public state and deleting an upvoted question succeeds", async () => {
  const id = await ask("Can you explain this again?");
  expect((await handlers.upvote(attendee(), id)).status).toBe(200);
  expect((await handlers.moderate(host({ pinned: true, answered: true }), id)).status).toBe(200);
  expect((await state()).questions.find((question) => question.id === id)).toMatchObject({ pinned: true, answered: true });
  expect((await handlers.deleteQuestion(host(), id)).status).toBe(200);
  expect((await state()).questions.some((question) => question.id === id)).toBe(false);
});
