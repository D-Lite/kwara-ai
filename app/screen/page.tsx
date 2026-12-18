"use client";

import { JoinPanel, Masthead, PollResults, request, useLive } from "../../components/live";
import { top, type SummitState } from "../../lib/model";

const load = () => request<SummitState>("/api/state");

export default function Screen() {
  const { data, online } = useLive(load);
  const questions = (data?.questions ?? []).filter((question) => !question.answered)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || top(a, b)).slice(0, 5);
  return (
    <div className="shell projector">
      <Masthead online={online} />
      <main>
        <h1>Kwara AI Summit 2026<span>.</span></h1>
        <div className="screen-grid">
          <JoinPanel projector />
          {data?.activePoll ? <section className="card">
            <p className="eyebrow">Live poll</p>
            <h2>{data.activePoll.question}</h2>
            <PollResults poll={data.activePoll} />
          </section> : <section className="card">
            <h2>Top questions</h2>
            {!questions.length && <p className="empty">{data ? "Scan the QR code to ask a question." : "Waiting for live questions…"}</p>}
            <ol className="entries screen-questions">{questions.map((question) =>
              <li key={question.id}>
                <p className="question-text">{question.text}</p>
                <span className="muted">{question.pinned ? "Pinned · " : ""}{question.upvotes} {question.upvotes === 1 ? "upvote" : "upvotes"}</span>
              </li>)}</ol>
          </section>}
        </div>
      </main>
    </div>
  );
}
