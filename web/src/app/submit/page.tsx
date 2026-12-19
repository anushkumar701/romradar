"use client";

import { useState } from "react";
import { PlusCircle, CheckCircle2 } from "lucide-react";
import { TurnstileWidget } from "@/components/TurnstileWidget";

export default function SubmitPage() {
  const [submissionType, setSubmissionType] = useState<"rom" | "source">("source");
  const [deviceCodename, setDeviceCodename] = useState("veux");
  const [romName, setRomName] = useState("");
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        submissionType,
        deviceCodename,
        romName: romName || undefined,
        url,
        notes: notes || undefined,
        turnstileToken: turnstileToken || undefined,
      }),
    });
    if (res.ok) {
      setDone(true);
      setUrl("");
      setNotes("");
    } else {
      const data = await res.json();
      setError(data.error ? JSON.stringify(data.error) : "Submission failed");
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-white flex items-center gap-2.5">
          <PlusCircle className="w-7 h-7 text-emerald-400" />
          Submit a ROM or Source
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Help expand ROMRadar by submitting a public Telegram channel, GitHub repo, XDA thread, or ROM release link. All submissions are reviewed before publishing.
        </p>
      </div>

      {done ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 flex items-center gap-3 text-emerald-200 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          Thank you! Your submission has been queued for admin review.
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Submission Type
            </label>
            <select
              value={submissionType}
              onChange={(e) => setSubmissionType(e.target.value as "rom" | "source")}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-800 text-sm text-white"
            >
              <option value="source">Telegram Channel / GitHub Repo / Source</option>
              <option value="rom">Specific ROM Release</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Device Codename (e.g. veux, peux)
            </label>
            <input
              type="text"
              required
              value={deviceCodename}
              onChange={(e) => setDeviceCodename(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-800 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              ROM Name (optional)
            </label>
            <input
              type="text"
              value={romName}
              onChange={(e) => setRomName(e.target.value)}
              placeholder="e.g. crDroid, Evolution X"
              className="w-full px-4 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-800 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Original URL (Telegram, GitHub, XDA, SourceForge)
            </label>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://t.me/..."
              className="w-full px-4 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-800 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-800 text-sm text-white"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <TurnstileWidget onToken={setTurnstileToken} />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition cursor-pointer"
          >
            Submit for Review
          </button>
        </form>
      )}
    </div>
  );
}
