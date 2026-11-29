"use client";

import { useCallback, useEffect, useState } from "react";

type Channel = {
  id: number;
  chatId: string;
  title: string;
  username: string | null;
  message: string | null;
  active: boolean;
  lastPostedAt: string | null;
};

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Telegram?: { WebApp: any };
  }
}

export default function Home() {
  const [initData, setInitData] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [handle, setHandle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const wa = window.Telegram?.WebApp;
    if (wa?.initData) {
      wa.ready();
      wa.expand();
      setInitData(wa.initData);
    } else {
      setInitData("");
    }
  }, []);

  const api = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const res = await fetch(path, {
        ...init,
        headers: { "Content-Type": "application/json", "x-telegram-init-data": initData ?? "" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
      return data;
    },
    [initData]
  );

  const load = useCallback(async () => {
    try {
      const data = await api("/api/channels");
      setChannels(data.channels);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);

  useEffect(() => {
    if (initData) load();
  }, [initData, load]);

  async function addChannel() {
    setBusy(true);
    setError("");
    try {
      await api("/api/channels", { method: "POST", body: JSON.stringify({ channel: handle, message }) });
      setHandle("");
      setMessage("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function update(id: number, patch: Partial<Pick<Channel, "active" | "message">>) {
    setError("");
    try {
      await api(`/api/channels/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(id: number) {
    setError("");
    try {
      await api(`/api/channels/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (initData === null) return <main />;

  if (!initData) {
    return (
      <main>
        <h1>Daily Channel Poster</h1>
        <p className="hint">Open this app from your Telegram bot to connect channels.</p>
      </main>
    );
  }

  return (
    <main>
      <h1>Daily Channel Poster</h1>
      <p className="hint">Connect a channel and the bot posts to it once a day.</p>

      <div className="form">
        <input
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder="@yourchannel"
          aria-label="Channel username or link"
          autoCapitalize="none"
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Daily post text (optional — leave empty to use the bot's default posts)"
          aria-label="Daily post text"
          maxLength={4096}
        />
        <button onClick={addChannel} disabled={busy || !handle.trim()}>
          {busy ? "Checking channel…" : "Connect channel"}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      <h2>Your channels</h2>
      {channels.length === 0 ? (
        <div className="empty">No channels yet. Add the bot as an admin of your channel, then connect it above.</div>
      ) : (
        <div className="list">
          {channels.map((c) => (
            <ChannelCard key={c.id} channel={c} onUpdate={update} onRemove={remove} />
          ))}
        </div>
      )}
    </main>
  );
}

function ChannelCard({
  channel,
  onUpdate,
  onRemove,
}: {
  channel: Channel;
  onUpdate: (id: number, patch: Partial<Pick<Channel, "active" | "message">>) => void;
  onRemove: (id: number) => void;
}) {
  const [draft, setDraft] = useState(channel.message ?? "");
  const dirty = draft.trim() !== (channel.message ?? "");

  return (
    <div className="card">
      <div className="row">
        <div>
          <div className="title">{channel.title}</div>
          <div className="hint">
            {channel.username ? `@${channel.username}` : channel.chatId}
            {channel.lastPostedAt && ` · last post ${new Date(channel.lastPostedAt).toLocaleDateString()}`}
          </div>
        </div>
        <span className={channel.active ? "status" : "status off"}>{channel.active ? "Posting daily" : "Paused"}</span>
      </div>

      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Default daily posts"
        aria-label={`Daily post text for ${channel.title}`}
        maxLength={4096}
      />

      <div className="actions">
        {dirty && (
          <button className="ghost" onClick={() => onUpdate(channel.id, { message: draft })}>
            Save text
          </button>
        )}
        <button className="ghost" onClick={() => onUpdate(channel.id, { active: !channel.active })}>
          {channel.active ? "Pause" : "Resume"}
        </button>
        <button className="danger" onClick={() => onRemove(channel.id)}>
          Remove
        </button>
      </div>
    </div>
  );
}
