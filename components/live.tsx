"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { percentages, type Poll } from "../lib/model";

export async function request<T>(path: string, headers: Record<string, string> = {}, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? headers : { ...headers, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(result?.error ?? "Connection failed. Try again.");
  }
  return response.json();
}

export function useLive<T>(load: (() => Promise<T>) | null, pauseWhenHidden = false) {
  const [data, setData] = useState<T>();
  const [online, setOnline] = useState<boolean>();
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    if (!load) return;
    const version = ++generation.current;
    try {
      const value = await load();
      if (version === generation.current) {
        setData(value);
        setOnline(true);
      }
    } catch {
      if (version === generation.current) setOnline(false);
    }
  }, [load]);

  useEffect(() => {
    if (!load) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let cycle = 0;
    async function tick() {
      const current = ++cycle;
      if (pauseWhenHidden && document.hidden) return;
      await refresh();
      if (active && current === cycle) timer = setTimeout(tick, 3000);
    }
    function onVisibility() {
      clearTimeout(timer);
      void tick();
    }
    if (pauseWhenHidden) document.addEventListener("visibilitychange", onVisibility);
    void tick();
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      generation.current++;
    };
  }, [load, pauseWhenHidden, refresh]);
  return { data, online, refresh };
}

export function Masthead({ online }: { online?: boolean }) {
  return (
    <header className="masthead">
      <a className="wordmark" href="/" aria-label="Kwara AI Summit home">
        <span className="summit-mark" aria-hidden="true">K<span>.</span></span>
        <span>KWARA <span className="wordmark-divider">/</span> AI SUMMIT</span>
      </a>
      {online === false && <span className="connection" role="status">Reconnecting</span>}
    </header>
  );
}

export function JoinPanel({ projector = false }: { projector?: boolean }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (
    <section className="join card">
      <p className="eyebrow">Computer Lab 2</p>
      <h2>Join the session</h2>
      {origin && <div className="qr"><QRCodeSVG value={origin} title="QR code for the attendee page" size={280} marginSize={4} /></div>}
      {origin && <a className="join-url" href={origin}>{new URL(origin).host}</a>}
      {!projector && <a className="button secondary" href="/screen" target="_blank" rel="noreferrer">Open projector view ↗</a>}
    </section>
  );
}

export function PollResults({ poll, choice }: { poll: Poll; choice?: string }) {
  const total = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const shares = percentages(poll.options.map((option) => option.votes));
  return (
    <>
      <ul className="results">
        {poll.options.map((option, index) => (
          <li key={option.id}>
            <div className="result-label"><span>{option.label}{option.id === choice && " · Your vote"}</span><strong>{shares[index]}%</strong></div>
            <progress max={100} value={shares[index]} aria-label={option.label} />
            <span className="muted result-count">{option.votes} {option.votes === 1 ? "vote" : "votes"}</span>
          </li>
        ))}
      </ul>
      <p className="muted">{total} {total === 1 ? "vote" : "votes"} total</p>
    </>
  );
}
