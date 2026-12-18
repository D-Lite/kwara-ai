"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Masthead, PollResults, request, useLive } from "../components/live";
import { top, type SummitState } from "../lib/model";

function attendeeId() {
  const cookie = document.cookie.match(/(?:^|;\s*)summit_client_id=([^;]*)/)?.[1];
  let stored: string | null = null;
  try { stored = localStorage.getItem("summit_client_id"); } catch { /* Use the cookie. */ }
  const knownId = [stored, cookie].find((value) =>
    value && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value));
  if (knownId) return knownId;

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  try { localStorage.setItem("summit_client_id", id); } catch { /* Use the cookie. */ }
  document.cookie = `summit_client_id=${id}; Path=/; Max-Age=2592000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  return id;
}

export default function Attendee() {
  const [client, setClient] = useState("");
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const [sort, setSort] = useState<"top" | "newest">("top");
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState<{ action: string; text: string; error: boolean }>();
  useEffect(() => setClient(attendeeId()), []);

  const load = useCallback(() => request<SummitState>("/api/state", { "x-client-id": client }), [client]);
  const { data, online, refresh } = useLive(client ? load : null, true);
  const poll = data?.activePoll;
  const choice = poll && data?.votedPollOptions[poll.id];
  const questions = [...(data?.questions ?? [])];
  if (sort === "top") questions.sort(top);

  async function perform(action: string, path: string, body?: unknown, done?: () => void) {
    setPending(action);
    setMessage(undefined);
    try {
      await request(path, { "x-client-id": client }, "POST", body);
      done?.();
      await refresh();
    } catch (cause) {
      setMessage({ action, text: (cause as Error).message, error: true });
      await refresh();
    } finally {
      setPending("");
    }
  }

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void perform("question", "/api/questions", { text, author }, () => {
      setText("");
      setMessage({ action: "question", text: "Your question is live.", error: false });
    });
  }

  function feedback(action: string) {
    return message?.action === action &&
      <p className={message.error ? "error" : "success"} role={message.error ? "alert" : "status"}>{message.text}</p>;
  }

  return (
    <div className="shell attendee">
      <Masthead online={online} />
      <main>
        <div className="hero">
          <p className="eyebrow">Kwara AI Summit 2026 · Computer Lab 2</p>
          <h1>Live Q&A<span>.</span></h1>
        </div>
        {poll && <section className="card poll">
          <p className="eyebrow">Live poll</p>
          <h2>{poll.question}</h2>
          {choice ? <PollResults poll={poll} choice={choice} /> : <div className="choices">
            {poll.options.map((option) =>
              <button key={option.id} className="secondary" disabled={!!pending}
                onClick={() => void perform("poll", `/api/polls/${poll.id}/vote`, { optionId: option.id })}>{option.label}</button>)}
          </div>}
          {feedback("poll")}
        </section>}
        <section className="card">
          <h2>Ask a question</h2>
          <form onSubmit={ask}>
            <label htmlFor="question">Your question</label>
            <textarea id="question" value={text} onChange={(event) => setText(event.target.value)}
              placeholder="What would you like to ask?" minLength={5} maxLength={280} required disabled={pending === "question"} />
            <div className="field-footer muted">{text.length}/280</div>
            <label htmlFor="author">Name <span className="muted">(optional)</span></label>
            <input id="author" value={author} onChange={(event) => setAuthor(event.target.value)}
              placeholder="Anonymous" maxLength={40} />
            <button type="submit" disabled={!client || !!pending}>{pending === "question" ? "Sending…" : "Post question"}</button>
            {feedback("question")}
          </form>
        </section>
        <section aria-labelledby="feed-title" className="feed">
          <div className="section-head">
            <h2 id="feed-title">Questions</h2>
            <div className="segmented" aria-label="Sort questions">
              <button aria-pressed={sort === "top"} onClick={() => setSort("top")}>Top</button>
              <button aria-pressed={sort === "newest"} onClick={() => setSort("newest")}>Newest</button>
            </div>
          </div>
          {!questions.length && <p className="empty">{data ? "No questions yet." : online === false ? "Waiting to reconnect…" : "Loading questions…"}</p>}
          <ul className="entries">
            {questions.map((question) => {
              const voted = data?.upvotedQuestionIds.includes(question.id) ?? false;
              const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(question.createdAt)) / 60000));
              const relative = elapsed < 1 ? "Just now" : elapsed < 60 ? `${elapsed} min ago`
                : elapsed < 1440 ? `${Math.floor(elapsed / 60)} hr ago` : `${Math.floor(elapsed / 1440)} d ago`;
              return <li key={question.id} className="card entry">
                <div>
                  <p className="question-text">{question.text}</p>
                  <p className="muted byline">{question.author} · <time dateTime={question.createdAt}>{relative}</time>
                    {question.answered && <span className="badge">Answered</span>}</p>
                  {feedback(question.id)}
                </div>
                <button className="upvote secondary" aria-pressed={voted} aria-label={`Upvote question, ${question.upvotes} votes`}
                  disabled={!!pending} onClick={() => void perform(question.id, `/api/questions/${question.id}/upvote`)}>
                  ↑ <strong>{question.upvotes}</strong>
                </button>
              </li>;
            })}
          </ul>
        </section>
      </main>
    </div>
  );
}
