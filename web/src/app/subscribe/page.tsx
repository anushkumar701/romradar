"use client";

import { useState } from "react";
import { Bell, Mail, CheckCircle2, AlertCircle } from "lucide-react";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function SubscribePage() {
  const [email, setEmail] = useState("");
  const [notifyNew, setNotifyNew] = useState(true);
  const [notifyUpdates, setNotifyUpdates] = useState(true);
  const [emailFeedback, setEmailFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const subscribeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "email",
          email,
          notifyNewRelease: notifyNew,
          notifyUpdates,
        }),
      });
      if (res.ok) {
        setEmailFeedback({
          ok: true,
          msg: "Subscribed! You will receive email alerts with a 1-click unsubscribe link.",
        });
        setEmail("");
      } else {
        setEmailFeedback({ ok: false, msg: "Failed to subscribe. Please check your email." });
      }
    } catch {
      setEmailFeedback({ ok: false, msg: "Network error while subscribing." });
    }
  };

  const subscribePush = async () => {
    setPushFeedback(null);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setPushFeedback({
          ok: false,
          msg: "Browser push notifications are not supported in this browser.",
        });
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushFeedback({ ok: false, msg: "Notification permission was not granted." });
        return;
      }
      const keyRes = await fetch("/api/push/vapid-public-key");
      if (!keyRes.ok) {
        setPushFeedback({ ok: false, msg: "Failed to fetch push configuration." });
        return;
      }
      const { publicKey } = await keyRes.json();
      if (!publicKey) {
        setPushFeedback({
          ok: false,
          msg: "Web Push VAPID key is not configured on this server yet.",
        });
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "web_push",
          pushSubscription: sub.toJSON(),
          notifyNewRelease: notifyNew,
          notifyUpdates,
        }),
      });

      setPushFeedback(
        res.ok
          ? { ok: true, msg: "Browser push notifications enabled!" }
          : { ok: false, msg: "Could not save push subscription." }
      );
    } catch {
      setPushFeedback({ ok: false, msg: "Failed to enable browser push notifications." });
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white flex items-center gap-2.5">
          <Bell className="w-7 h-7 text-emerald-400" />
          ROM Release Alerts
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Get notified when new ROMs or updates are verified—no account required.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
        <h2 className="font-bold text-white flex items-center gap-2">
          <Mail className="w-4 h-4 text-emerald-400" />
          Email Notifications
        </h2>
        <form onSubmit={subscribeEmail} className="space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-4 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-800 text-sm text-white"
          />
          <div className="flex items-center gap-6 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyNew}
                onChange={(e) => setNotifyNew(e.target.checked)}
              />
              New ROM releases
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyUpdates}
                onChange={(e) => setNotifyUpdates(e.target.checked)}
              />
              ROM updates
            </label>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition cursor-pointer"
          >
            Subscribe via Email
          </button>
          {emailFeedback && (
            <p
              className={`text-xs flex items-center gap-1.5 ${
                emailFeedback.ok ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {emailFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              {emailFeedback.msg}
            </p>
          )}
        </form>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
        <h2 className="font-bold text-white flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-400" />
          Browser Push Notifications
        </h2>
        <p className="text-xs text-slate-400">
          Receive instant browser notifications when new verified ROMs are published.
        </p>
        <button
          onClick={subscribePush}
          className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm transition cursor-pointer"
        >
          Enable Browser Push
        </button>
        {pushFeedback && (
          <p
            className={`text-xs flex items-center gap-1.5 ${
              pushFeedback.ok ? "text-emerald-300" : "text-rose-400"
            }`}
          >
            {pushFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {pushFeedback.msg}
          </p>
        )}
      </div>
    </div>
  );
}
