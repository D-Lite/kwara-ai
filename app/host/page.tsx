"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { JoinPanel, Masthead, request, useLive } from "../../components/live";
import type { HostState } from "../../lib/model";

export default function Host() {
  const [pin, setPin] = useState("");
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("unanswered");
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState(["", ""]);

  useEffect(() => {
    const saved = sessionStorage.getItem("summit_host_pin");
    if (!saved) return;
    let active = true;
    setBusy(true);
    void request("/api/host/state", { "x-host-pin": saved })
      .then(() => { if (active) setPin(saved); })
      .catch(() => { if (active) sessionStorage.removeItem("summit_host_pin"); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);
  const load = useCallback(() => request<HostState>("/api/host/state", { "x-host-pin": pin }), [pin]);
  const { data, online, refresh } = useLive(pin ? load : null);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      await request("/api/host/state", { "x-host-pin": entry.trim() });
      sessionStorage.setItem("summit_host_pin", entry.trim());
      setPin(entry.trim());
    } catch (cause) {
      setNotice((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function mutate(path: string, method: string, body?: unknown, done?: () => void) {
    setBusy(true);
    setNotice("");
    try {
      await request(path, { "x-host-pin": pin }, method, body);
      done?.();
      await refresh();
    } catch (cause) {
      setNotice((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const visibleQuestions = data?.questions.filter((question) =>
    filter === "all" || question.answered === (filter === "answered")) ?? [];

  if (!pin) return (
    <div className="shell narrow">
      <Masthead />
      <main className="card gate">
        <p className="eyebrow">Speaker access</p>
        <h1>Host sign-in</h1>
        <form onSubmit={unlock}>
          <label htmlFor="pin">Host PIN</label>
          <input id="pin" type="password" value={entry} onChange={(event) => setEntry(event.target.value)} required />
          <button disabled={busy}>Unlock dashboard</button>
          {notice && <p className="error" role="alert">{notice}</p>}
        </form>
      </main>
    </div>
  );

  return (
    <div className="shell host">
      <Masthead online={online} />
      <main>
        <div className="hero section-head">
          <div><p className="eyebrow">Computer Lab 2</p><h1>Host dashboard<span>.</span></h1></div>
          <button className="secondary" onClick={() => {
            sessionStorage.removeItem("summit_host_pin");
            setPin(""); setEntry(""); setNotice("");
          }}>Lock</button>
        </div>
        {notice && <p className="error host-notice" role="alert">{notice}</p>}
        <div className="host-grid">
          <div className="host-stack">
            <JoinPanel />
            <section className="card">
              <h2>Poll manager</h2>
              <form onSubmit={(event) => {
                event.preventDefault();
                void mutate("/api/host/polls", "POST", { question: prompt, options }, () => {
                  setPrompt(""); setOptions(["", ""]);
                });
              }}>
                <label htmlFor="prompt">Poll question</label>
                <input id="prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)}
                  minLength={5} maxLength={200} required />
                {options.map((option, index) => (
                  <label key={index}>Option {index + 1}
                    <input value={option} onChange={(event) => setOptions(options.map((value, i) =>
                      i === index ? event.target.value : value))} maxLength={100} required />
                  </label>
                ))}
                <div className="actions">
                  <button type="button" className="secondary" disabled={options.length >= 5}
                    onClick={() => setOptions([...options, ""])}>Add option</button>
                  {options.length > 2 && <button type="button" className="secondary"
                    onClick={() => setOptions(options.slice(0, -1))}>Remove last option</button>}
                  <button disabled={busy}>Create poll</button>
                </div>
              </form>
              <ul className="entries host-list">
                {data?.polls.map((poll) => {
                  const path = `/api/host/polls/${poll.id}`;
                  return <li key={poll.id}>
                    <strong>{poll.question}</strong> {poll.isOpen && <span className="badge">Open</span>}
                    <p className="muted">{poll.options.reduce((sum, option) => sum + option.votes, 0)} votes</p>
                    <div className="actions">
                      <button className="secondary" disabled={busy}
                        onClick={() => void mutate(path, "PATCH", { open: !poll.isOpen })}>{poll.isOpen ? "Close" : "Open"}</button>
                      <button className="danger" disabled={busy} onClick={() => {
                        if (window.confirm("Delete this poll and its votes?")) void mutate(path, "DELETE");
                      }}>Delete</button>
                    </div>
                  </li>;
                })}
              </ul>
            </section>
          </div>
          <section className="card">
            <div className="section-head">
              <h2>Moderate questions</h2>
              <select aria-label="Filter questions" value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="unanswered">Unanswered</option>
                <option value="answered">Answered</option>
                <option value="all">All</option>
              </select>
            </div>
            {!visibleQuestions.length
              ? <p className="empty">{data ? "No questions here." : "Loading questions…"}</p>
              : <ul className="entries host-list">{visibleQuestions.map((question) => {
                const path = `/api/host/questions/${question.id}`;
                return <li key={question.id}>
                  <p className="question-text">{question.text}</p>
                  <p className="muted byline">{question.author} · {question.upvotes} upvotes
                    {question.pinned && <span className="badge">Pinned</span>}
                    {question.answered && <span className="badge">Answered</span>}</p>
                  <div className="actions">
                    <button className="secondary" disabled={busy}
                      onClick={() => void mutate(path, "PATCH", { pinned: !question.pinned })}>{question.pinned ? "Unpin" : "Pin"}</button>
                    <button className="secondary" disabled={busy}
                      onClick={() => void mutate(path, "PATCH", { answered: !question.answered })}>
                      {question.answered ? "Mark unanswered" : "Mark answered"}
                    </button>
                    <button className="danger" disabled={busy} onClick={() => {
                      if (window.confirm("Delete this question?")) void mutate(path, "DELETE");
                    }}>Delete</button>
                  </div>
                </li>;
              })}</ul>}
          </section>
        </div>
      </main>
    </div>
  );
}
