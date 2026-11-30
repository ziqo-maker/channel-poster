"use client";

import { useCallback, useEffect, useState } from "react";

type Status = "PENDING" | "ACTIVE" | "PAUSED" | "REJECTED" | "BOT_REMOVED";
type Channel = {
  id: number;
  chatId: string;
  title: string;
  username: string | null;
  status: Status;
  rejectReason: string | null;
  lastPostedAt: string | null;
};
type Pending = Channel & { user: { firstName: string | null; username: string | null } };
type Me = {
  user: { firstName: string | null; balance: string; isAdmin: boolean };
  userReward: string;
  ownerReward: string;
  maxPerCode: number;
  botUsername: string | null;
  ledger: { id: number; type: "REDEEM_USER" | "REDEEM_OWNER"; amount: string; createdAt: string }[];
};
type Tab = "channels" | "redeem" | "review";
type Template = { hasCustom: boolean; preview: string | null };

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Telegram?: { WebApp: any };
  }
}

export default function Home() {
  const [initData, setInitData] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("channels");
  const [me, setMe] = useState<Me | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [template, setTemplate] = useState<Template | null>(null);
  const [handle, setHandle] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const wa = window.Telegram?.WebApp;
    if (wa?.initData) {
      wa.ready();
      wa.expand();
      setInitData(wa.initData);
      const start: string | undefined = wa.initDataUnsafe?.start_param;
      if (start) {
        setCode(start.toUpperCase());
        setTab("redeem");
      }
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

  const refresh = useCallback(async () => {
    try {
      const [m, c] = await Promise.all([api("/api/me"), api("/api/channels")]);
      setMe(m);
      setChannels(c.channels);
      if (m.user.isAdmin) setPending((await api("/api/admin/channels")).channels);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);

  useEffect(() => {
    if (initData) refresh();
  }, [initData, refresh]);

  const loadTemplate = useCallback(async () => {
    try {
      setTemplate(await api("/api/admin/template"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);

  useEffect(() => {
    if (tab === "review" && me?.user.isAdmin) loadTemplate();
  }, [tab, me?.user.isAdmin, loadTemplate]);

  /** Runs an action, shows its error/notice, then reloads data. */
  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const msg = await fn();
      if (msg) setNotice(msg);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Opens Telegram's "add bot as admin" screen for a channel the user picks. */
  function addBotToChannel() {
    if (!me?.botUsername) {
      setError("The bot username isn’t configured on the server (BOT_USERNAME).");
      return;
    }
    const url = `https://t.me/${me.botUsername}?startchannel&admin=post_messages`;
    const wa = window.Telegram?.WebApp;
    if (wa?.openTelegramLink) wa.openTelegramLink(url);
    else window.open(url, "_blank");
  }

  const submitChannel = (channel: string) =>
    run(async () => {
      await api("/api/channels", { method: "POST", body: JSON.stringify({ channel }) });
      setHandle("");
      return "Submitted. You’ll get a message here when it’s reviewed.";
    });

  const channelAction = (id: number, action: "pause" | "resume") =>
    run(async () => {
      await api(`/api/channels/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
    });

  const testPost = (id: number) =>
    run(async () => {
      await api(`/api/channels/${id}/test`, { method: "POST" });
      return "Test post sent. Check your channel.";
    });

  const verify = (id: number) =>
    run(async () => {
      await api(`/api/channels/${id}/verify`, { method: "POST" });
      return "Verified. Daily posts will continue.";
    });

  const remove = (id: number) =>
    run(async () => {
      await api(`/api/channels/${id}`, { method: "DELETE" });
    });

  const redeem = () =>
    run(async () => {
      const r = await api("/api/promo/redeem", { method: "POST", body: JSON.stringify({ code }) });
      setCode("");
      return `Code redeemed. You earned ${r.reward} USDT.`;
    });

  const review = (id: number, action: "approve" | "reject", reason: string) =>
    run(async () => {
      await api(`/api/admin/channels/${id}`, { method: "PATCH", body: JSON.stringify({ action, reason }) });
    });

  const uploadTemplate = (file: File) =>
    run(async () => {
      const form = new FormData();
      form.append("image", file);
      const res = await fetch("/api/admin/template", {
        method: "POST",
        headers: { "x-telegram-init-data": initData ?? "" },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Upload failed. Try again.");
      await loadTemplate();
      return "Image updated. New posts will use it.";
    });

  const removeTemplate = () =>
    run(async () => {
      await api("/api/admin/template", { method: "DELETE" });
      await loadTemplate();
      return "Back to the default image.";
    });

  if (initData === null) return <main />;

  if (!initData) {
    return (
      <main>
        <h1>Daily Promo Channels</h1>
        <p className="hint">Open this app from Telegram to connect channels and redeem codes.</p>
      </main>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "channels", label: "My channels" },
    { id: "redeem", label: "Redeem" },
    ...(me?.user.isAdmin ? [{ id: "review" as Tab, label: `Admin${pending.length ? ` (${pending.length})` : ""}` }] : []),
  ];

  return (
    <main>
      <div className="top">
        <div>
          <h1>Daily Promo Channels</h1>
          <p className="hint">Daily promo codes for approved channels.</p>
        </div>
        <div className="balance">
          <div className="amount">{me?.user.balance ?? "0.00000"}</div>
          <div className="hint">USDT earned</div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setError("");
              setNotice("");
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      {tab === "channels" && (
        <>
          <div className="step">
            <h3>1. Add the bot to your channel</h3>
            <p className="hint">Telegram will ask you to pick a channel and confirm the bot’s admin rights.</p>
            <button onClick={addBotToChannel}>Add bot to channel</button>
          </div>

          <div className="step">
            <h3>2. Submit the channel for review</h3>
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@yourchannel"
              aria-label="Channel username or link"
              autoCapitalize="none"
            />
            <button onClick={() => submitChannel(handle)} disabled={busy || !handle.trim()}>
              {busy ? "Checking channel…" : "Submit for review"}
            </button>
          </div>

          <h2>Your channels</h2>
          {channels.length === 0 ? (
            <div className="empty">No channels yet. Add the bot to your channel, then submit it above.</div>
          ) : (
            <div className="list">
              {channels.map((c) => (
                <div className="card" key={c.id}>
                  <div className="row">
                    <div>
                      <div className="title">{c.title}</div>
                      <div className="hint">{c.username ? `@${c.username}` : c.chatId}</div>
                    </div>
                    <StatusLabel status={c.status} />
                  </div>

                  {c.status === "PENDING" && <p className="hint">The bot is an admin. We’ll message you here once it’s reviewed.</p>}
                  {c.status === "REJECTED" && (
                    <p className="note">{c.rejectReason ? `Rejected: ${c.rejectReason}` : "Rejected."}</p>
                  )}
                  {c.status === "BOT_REMOVED" && (
                    <p className="note">
                      The bot lost admin access, so daily posts stopped. Add it again, then tap Verify.
                    </p>
                  )}
                  {c.status === "ACTIVE" && c.lastPostedAt && (
                    <p className="hint">Last post {new Date(c.lastPostedAt).toLocaleDateString()}</p>
                  )}

                  <div className="actions wrap">
                    {(c.status === "ACTIVE" || c.status === "PAUSED") && (
                      <button className="ghost" onClick={() => testPost(c.id)} disabled={busy}>Send test post</button>
                    )}
                    {c.status === "ACTIVE" && <button className="ghost" onClick={() => channelAction(c.id, "pause")}>Pause</button>}
                    {c.status === "PAUSED" && <button className="ghost" onClick={() => channelAction(c.id, "resume")}>Resume</button>}
                    {c.status === "BOT_REMOVED" && (
                      <>
                        <button className="ghost" onClick={addBotToChannel}>Add bot</button>
                        <button onClick={() => verify(c.id)} disabled={busy}>Verify</button>
                      </>
                    )}
                    {c.status === "REJECTED" && c.username && (
                      <button className="ghost" onClick={() => submitChannel(`@${c.username}`)}>Resubmit</button>
                    )}
                    <button className="danger" onClick={() => remove(c.id)}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "redeem" && (
        <>
          <div className="form">
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Promo code"
              aria-label="Promo code"
              autoCapitalize="characters"
              maxLength={16}
            />
            <button onClick={redeem} disabled={busy || !code.trim()}>
              {busy ? "Redeeming…" : `Redeem and earn ${me?.userReward ?? "0.00125"} USDT`}
            </button>
            <p className="hint">
              You must be subscribed to the channel that posted the code. The first {me?.maxPerCode ?? 75} users to redeem each
              code earn {me?.userReward ?? "0.00125"} USDT each, and the channel owner earns {me?.ownerReward ?? "0.00075"} USDT for
              each of them.
            </p>
          </div>

          <h2>Recent earnings</h2>
          {!me || me.ledger.length === 0 ? (
            <div className="empty">Nothing yet. Redeem a code from a channel you follow.</div>
          ) : (
            <div className="ledger">
              {me.ledger.map((l) => (
                <div className="row" key={l.id}>
                  <div>
                    <div>{l.type === "REDEEM_USER" ? "You redeemed a code" : "Your channel’s code was redeemed"}</div>
                    <div className="hint">{new Date(l.createdAt).toLocaleString()}</div>
                  </div>
                  <span className="plus">+{l.amount}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "review" && me?.user.isAdmin && (
        <>
          <h2>Waiting for review</h2>
          {pending.length === 0 ? (
            <div className="empty">No channels are waiting for review.</div>
          ) : (
            <div className="list">
              {pending.map((c) => (
                <ReviewCard key={c.id} channel={c} busy={busy} onReview={review} />
              ))}
            </div>
          )}

          <h2>Post image</h2>
          <div className="card">
            {template?.preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="preview" src={template.preview} alt="Preview of the daily post image" />
            ) : (
              <p className="hint">Loading preview…</p>
            )}
            <p className="hint">
              {template?.hasCustom ? "Custom JPG in use." : "Default image in use."} Every post adds that day’s
              promo code in a bar along the bottom of this image. JPG, at least 400×300, up to 4 MB.
            </p>
            <input
              type="file"
              accept="image/jpeg"
              aria-label="Upload a JPG for the daily post image"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadTemplate(f);
                e.target.value = "";
              }}
            />
            {template?.hasCustom && (
              <div className="actions">
                <button className="danger" disabled={busy} onClick={removeTemplate}>Use default image</button>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  );
}

function StatusLabel({ status }: { status: Status }) {
  const text: Record<Status, string> = {
    PENDING: "In review",
    ACTIVE: "Posting daily",
    PAUSED: "Paused",
    REJECTED: "Rejected",
    BOT_REMOVED: "Bot removed",
  };
  const cls = status === "ACTIVE" ? "status" : status === "BOT_REMOVED" || status === "REJECTED" ? "status bad" : "status off";
  return <span className={cls}>{text[status]}</span>;
}

function ReviewCard({
  channel,
  busy,
  onReview,
}: {
  channel: Pending;
  busy: boolean;
  onReview: (id: number, action: "approve" | "reject", reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="card">
      <div>
        <div className="title">{channel.title}</div>
        <div className="hint">
          {channel.username ? (
            <a href={`https://t.me/${channel.username}`} target="_blank" rel="noreferrer">@{channel.username}</a>
          ) : (
            channel.chatId
          )}
          {" · submitted by "}
          {channel.user.username ? `@${channel.user.username}` : channel.user.firstName ?? "unknown"}
        </div>
      </div>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (only used if you reject)"
        aria-label={`Rejection reason for ${channel.title}`}
        maxLength={500}
      />
      <div className="actions">
        <button className="danger" disabled={busy} onClick={() => onReview(channel.id, "reject", reason)}>Reject</button>
        <button disabled={busy} onClick={() => onReview(channel.id, "approve", "")}>Approve</button>
      </div>
    </div>
  );
}
