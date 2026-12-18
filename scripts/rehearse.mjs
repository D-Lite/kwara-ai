import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:4173");
const pin = process.env.HOST_PIN;
assert(pin, "Set HOST_PIN to the local host PIN.");
assert(["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "Rehearse against the local preview.");

const clients = Array.from({ length: 100 }, () => crypto.randomUUID());
const durations = [];

async function call(path, { method = "GET", body, client, host = false, status = 200 } = {}) {
  const headers = new Headers();
  if (client) headers.set("x-client-id", client);
  if (host) headers.set("x-host-pin", pin);
  if (body) headers.set("content-type", "application/json");
  const started = performance.now();
  const response = await fetch(new URL(path, base), { method, headers, body: body && JSON.stringify(body) });
  const text = await response.text();
  if (path === "/api/state") durations.push(performance.now() - started);
  assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 220)}`);
  return JSON.parse(text);
}

const pages = await Promise.all(["/", "/host", "/screen"].map(async (path) => {
  const response = await fetch(new URL(path, base));
  assert.equal(response.status, 200);
  return response.text();
}));
["Live Q&amp;A", "Host sign-in", "Kwara AI Summit 2026"].forEach((title, i) => {
  assert(pages[i].includes(title), `Expected page title ${title}`);
});

const before = await call("/api/state");
assert.equal(before.activePoll, null, "Close the active local poll before running the rehearsal.");
const seededQuestions = [];
let poll;
try {
  for (let i = 0; i < 10; i++) {
    const { id } = await call("/api/questions", {
      method: "POST", status: 201, client: clients[i], body: { text: `Rehearsal question ${i + 1}` },
    });
    seededQuestions.push(id);
  }
  await call(`/api/questions/${seededQuestions[0]}/upvote`, { method: "POST", client: clients[0] });
  await call(`/api/host/questions/${seededQuestions[0]}`, {
    method: "PATCH", host: true, body: { pinned: true },
  });

  poll = await call("/api/host/polls", {
    method: "POST", host: true, status: 201,
    body: { question: "Which rehearsal option?", options: ["First", "Second"], open: true },
  });
  for (let round = 0; round < 3; round++) {
    const start = performance.now();
    await Promise.all(clients.map(async (client, i) => {
      if (round !== 1) await delay(i * 30);
      if (round === 1) await call(`/api/polls/${poll.id}/vote`, {
        method: "POST", client, status: 201, body: { optionId: i % 2 ? "opt_2" : "opt_1" },
      });
      const state = await call("/api/state", { client });
      assert(state.questions.some(({ id, pinned }) => id === seededQuestions[0] && pinned));
      assert.equal(state.activePoll.id, poll.id);
      if (round > 0) assert.equal(state.votedPollOptions[poll.id], i % 2 ? "opt_2" : "opt_1");
    }));
    await delay(Math.max(0, 3000 - (performance.now() - start)));
  }
  const snapshot = await call("/api/state");
  assert.deepEqual(snapshot.activePoll.options.map(({ votes }) => votes), [50, 50]);
  const ordered = durations.sort((a, b) => a - b);
  const p95 = Math.round(ordered[Math.ceil(ordered.length * .95) - 1]);
  console.log(`100 attendees, ${durations.length} state reads, 100 votes, state p95 ${p95} ms`);
} finally {
  if (poll) await call(`/api/host/polls/${poll.id}`, { method: "DELETE", host: true });
  for (const id of seededQuestions) await call(`/api/host/questions/${id}`, { method: "DELETE", host: true });
}
