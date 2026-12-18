"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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

export function useLive<T>(load: (() => Promise<T>) | null) {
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
    async function tick() {
      await refresh();
      if (active) timer = setTimeout(tick, 3000);
    }
    void tick();
    return () => {
      active = false;
      clearTimeout(timer);
      generation.current++;
    };
  }, [load, refresh]);
  return { data, online, refresh };
}

export function Masthead({ online }: { online?: boolean }) {
  return (
    <header className="masthead">
      <a className="wordmark" href="/">KWARA<span> / </span>AI SUMMIT</a>
      {online !== undefined && <span className="connection" data-online={online}>{online ? "Live" : "Reconnecting"}</span>}
    </header>
  );
}
