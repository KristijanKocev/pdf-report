import Link from "next/link";
import { notFound } from "next/navigation";

import { AppShellHeader } from "@/components/app-shell-header";
import { isAdminUser, requireUser } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AiReport, ReportTotals, SpendEntryRow } from "@/lib/types";

type ReportPageProps = {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function coerceAiReport(value: unknown): AiReport {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  const toStringArray = (input: unknown) =>
    Array.isArray(input)
      ? input
          .map((item) => String(item ?? "").trim())
          .filter((item) => item.length > 0)
      : [];

  return {
    executive_summary: String(row.executive_summary ?? "No summary available."),
    key_findings: toStringArray(row.key_findings),
    risks: toStringArray(row.risks),
    recommendations: toStringArray(row.recommendations),
    participant_friendly_summary: String(
      row.participant_friendly_summary ?? "No participant summary available.",
    ),
  };
}

function coerceTotals(value: unknown): ReportTotals {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const categoriesRaw = Array.isArray(row.categories) ? row.categories : [];

  const categories = categoriesRaw.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const entry = item as Record<string, unknown>;
    const allocated = Number(entry.allocated ?? 0);
    const spent = Number(entry.spent ?? 0);
    const remaining = Number(entry.remaining ?? 0);

    if (!Number.isFinite(allocated) || !Number.isFinite(spent) || !Number.isFinite(remaining)) {
      return [];
    }

    return {
      category: String(entry.category ?? "Uncategorized"),
      allocated: Number(allocated.toFixed(2)),
      spent: Number(spent.toFixed(2)),
      remaining: Number(remaining.toFixed(2)),
    };
  });

  const allocatedTotal = Number(row.allocated_total ?? 0);
  const spentTotal = Number(row.spent_total ?? 0);

  return {
    allocated_total: Number.isFinite(allocatedTotal) ? Number(allocatedTotal.toFixed(2)) : 0,
    spent_total: Number.isFinite(spentTotal) ? Number(spentTotal.toFixed(2)) : 0,
    remaining_total: Number((allocatedTotal - spentTotal).toFixed(2)),
    categories,
  };
}

function coerceSpendEntries(value: unknown): SpendEntryRow[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const row = item as Record<string, unknown>;
    const amount = Number(row.amount ?? 0);
    if (!Number.isFinite(amount)) {
      return [];
    }

    return {
      id: String(row.id ?? ""),
      plan_id: String(row.plan_id ?? ""),
      user_id: String(row.user_id ?? ""),
      category: String(row.category ?? ""),
      description: String(row.description ?? ""),
      amount: Number(amount.toFixed(2)),
      spent_on: String(row.spent_on ?? ""),
      created_at: String(row.created_at ?? ""),
    };
  });
}

export default async function ReportDetailPage({ params, searchParams }: ReportPageProps) {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const { reportId } = await params;
  const query = await searchParams;
  const success = firstParam(query, "success");

  const { data: reportRow, error: reportError } = await supabase
    .from("reports")
    .select("*")
    .eq("id", reportId)
    .eq("user_id", user.id)
    .single();

  if (reportError || !reportRow) {
    notFound();
  }

  const { data: planRow } = await supabase
    .from("plans")
    .select("id, original_name")
    .eq("id", String(reportRow.plan_id))
    .single<{ id: string; original_name: string }>();

  const { data: spendRows } = await supabase
    .from("spend_entries")
    .select("*")
    .eq("plan_id", String(reportRow.plan_id))
    .eq("user_id", user.id)
    .order("spent_on", { ascending: false });

  const aiReport = coerceAiReport(reportRow.ai_report);
  const totals = coerceTotals(reportRow.totals);
  const spendEntries = coerceSpendEntries(spendRows);

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-8">
      <AppShellHeader email={user.email} isAdmin={isAdminUser(user)} />

      {success ? <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{success}</p> : null}

      <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Generated Report</p>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">{planRow?.original_name ?? "NDIS Plan"}</h1>
            <p className="text-xs text-slate-500">Report ID: {reportId}</p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/dashboard"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
            >
              Back to dashboard
            </Link>
            <Link
              href={`/reports/${reportId}/download`}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Download PDF
            </Link>
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h2 className="text-base font-semibold text-slate-900">Executive Summary</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">{aiReport.executive_summary}</p>
        </section>

        <section className="mt-4 grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Allocated</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">AUD {totals.allocated_total.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Spent</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">AUD {totals.spent_total.toFixed(2)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Remaining</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">AUD {totals.remaining_total.toFixed(2)}</p>
          </div>
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Key Findings</h3>
            <ul className="mt-2 grid gap-2 text-sm text-slate-700">
              {aiReport.key_findings.map((item) => (
                <li key={item} className="rounded-md bg-white px-2 py-1">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Risks</h3>
            <ul className="mt-2 grid gap-2 text-sm text-slate-700">
              {aiReport.risks.map((item) => (
                <li key={item} className="rounded-md bg-white px-2 py-1">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Recommendations</h3>
            <ul className="mt-2 grid gap-2 text-sm text-slate-700">
              {aiReport.recommendations.map((item) => (
                <li key={item} className="rounded-md bg-white px-2 py-1">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Participant-Friendly Summary</h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">
            {aiReport.participant_friendly_summary}
          </p>
        </section>

        <section className="mt-6 rounded-xl border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-900">Recent Spend Entries</h3>
          {spendEntries.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">No spend entries were recorded for this plan.</p>
          ) : (
            <div className="mt-2 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-slate-500">
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Category</th>
                    <th className="pb-2">Description</th>
                    <th className="pb-2 text-right">Amount (AUD)</th>
                  </tr>
                </thead>
                <tbody>
                  {spendEntries.map((entry) => (
                    <tr key={entry.id} className="border-t border-slate-200 text-slate-700">
                      <td className="py-2">{entry.spent_on}</td>
                      <td className="py-2">{entry.category}</td>
                      <td className="py-2">{entry.description}</td>
                      <td className="py-2 text-right">{entry.amount.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </article>
    </main>
  );
}
