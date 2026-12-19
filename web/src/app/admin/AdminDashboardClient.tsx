"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface OverviewData {
  liveReleaseCount: number;
  openReportsCount: number;
  pendingSubmissionsCount: number;
  lastSuccessAt: string | null;
  staleWarning: boolean;
  totalDevicesCount?: number;
  devicesSearchedCount?: number;
  estimatedNights?: number;
  queueNoTask24h?: boolean;
  queueByKindState?: { kind: string; state: string; count: number }[];
}

interface OpenReport {
  id: number;
  releaseId: number;
  reason: string;
  reporterNote: string | null;
  createdAt: string;
  romName: string;
  romVersion: string | null;
  deviceCodename: string;
  downloadUrl: string | null;
  linkStatus: string | null;
  linkCheckedAt: string | null;
}

interface PendingSubmission {
  id: number;
  submissionType: string;
  deviceCodename: string;
  romName: string | null;
  url: string;
  notes: string | null;
  createdAt: string;
  host: string;
  safetyResult: string;
}

export default function AdminDashboardClient() {
  const router = useRouter();
  const [tab, setTab] = useState<"reports" | "submissions">("reports");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [reports, setReports] = useState<OpenReport[]>([]);
  const [submissions, setSubmissions] = useState<PendingSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [ovRes, repRes, subRes] = await Promise.all([
        fetch("/api/admin/overview"),
        fetch("/api/admin/reports"),
        fetch("/api/admin/submissions"),
      ]);
      if (ovRes.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (ovRes.ok) setOverview(await ovRes.json());
      if (repRes.ok) {
        const d = await repRes.json();
        setReports(d.reports || []);
      }
      if (subRes.ok) {
        const d = await subRes.json();
        setSubmissions(d.submissions || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleReportAction(
    id: number,
    action: "hide_build" | "dismiss" | "recheck"
  ) {
    setBusyId(id);
    try {
      await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmissionAction(
    id: number,
    status: "approved" | "rejected"
  ) {
    setBusyId(id);
    try {
      await fetch("/api/admin/submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">
            Admin
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Unresolved user reports and pending submissions.
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
        >
          Sign out
        </button>
      </div>

      {/* Read-only Status Strip */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className={`inline-block h-3 w-3 rounded-full ${
              overview?.staleWarning ? "bg-amber-500" : "bg-emerald-500"
            }`}
            aria-label={overview?.staleWarning ? "Stale warning" : "Healthy"}
          />
          <div>
            <div className="text-sm font-semibold text-[var(--text)]">
              {overview?.staleWarning
                ? "Collector stale (> 2h since last success)"
                : "Collector healthy"}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Last success:{" "}
              {overview?.lastSuccessAt
                ? new Date(overview.lastSuccessAt).toLocaleString()
                : "Never"}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <div>
            <span className="text-[var(--text-muted)]">Live releases: </span>
            <strong className="text-[var(--text)]">
              {overview?.liveReleaseCount ?? "—"}
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Devices searched: </span>
            <strong className="text-[var(--text)]">
              {overview?.devicesSearchedCount ?? 0}/{overview?.totalDevicesCount ?? 0}
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Est. backlog: </span>
            <strong className="text-[var(--text)]">
              {overview?.estimatedNights ?? 0} nights
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Open reports: </span>
            <strong className="text-[var(--text)]">
              {overview?.openReportsCount ?? "—"}
            </strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Pending submissions: </span>
            <strong className="text-[var(--text)]">
              {overview?.pendingSubmissionsCount ?? "—"}
            </strong>
          </div>
        </div>
        {overview?.queueByKindState && overview.queueByKindState.length > 0 && (
          <div className="w-full flex flex-wrap gap-2 pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
            {overview.queueByKindState.map((q) => (
              <span
                key={`${q.kind}-${q.state}`}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-0.5"
              >
                {q.kind} ({q.state}): {q.count}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--border)] pb-2">
        <button
          type="button"
          onClick={() => setTab("reports")}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer ${
            tab === "reports"
              ? "bg-[var(--accent)] text-white"
              : "bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)]"
          }`}
        >
          Reports ({reports.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("submissions")}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer ${
            tab === "submissions"
              ? "bg-[var(--accent)] text-white"
              : "bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)]"
          }`}
        >
          Submissions ({submissions.length})
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]">
          Loading…
        </div>
      ) : tab === "reports" ? (
        reports.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]">
            No unresolved reports.
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/roms/${r.releaseId}`}
                      className="font-semibold text-[var(--accent-text)] hover:underline"
                    >
                      {r.romName} {r.romVersion || ""} ({r.deviceCodename})
                    </Link>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Reason: <span className="font-medium text-[var(--text)]">{r.reason}</span> · Link status:{" "}
                      <span className="font-medium text-[var(--text)]">{r.linkStatus || "unchecked"}</span>
                    </p>
                    {r.reporterNote && (
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Note: {r.reporterNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleReportAction(r.id, "recheck")}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
                    >
                      Re-check
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleReportAction(r.id, "hide_build")}
                      className="min-h-[44px] rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
                    >
                      Hide build
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleReportAction(r.id, "dismiss")}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : submissions.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]">
          No pending submissions.
        </div>
      ) : (
        <div className="space-y-3">
          {submissions.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-medium text-[var(--text)]">
                      {s.submissionType}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">
                      {s.deviceCodename}
                    </span>
                    {s.romName && (
                      <span className="text-[var(--text)] font-medium">
                        {s.romName}
                      </span>
                    )}
                    <span className="text-[var(--text-muted)]">
                      Host: <strong className="text-[var(--text)]">{s.host}</strong> · {s.safetyResult}
                    </span>
                  </div>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block truncate text-sm text-[var(--accent-text)] hover:underline"
                  >
                    {s.url}
                  </a>
                  {s.notes && (
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      {s.notes}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleSubmissionAction(s.id, "approved")}
                    className="min-h-[44px] rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleSubmissionAction(s.id, "rejected")}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-red-500 cursor-pointer disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
