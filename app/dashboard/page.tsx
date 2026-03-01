import Link from "next/link";

import { AppShellHeader } from "@/components/app-shell-header";
import { SubmitButton } from "@/components/submit-button";
import { isAdminUser, requireUser } from "@/lib/auth";
import { parseBudgetLines } from "@/lib/budget";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PlanRow, SpendEntryRow } from "@/lib/types";

import {
  addSpendEntryAction,
  deleteSpendEntryAction,
  generateReportAction,
  uploadPlanAction,
} from "@/app/dashboard/actions";

type DashboardPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type ReportListRow = {
  id: string;
  plan_id: string;
  created_at: string;
};

function firstParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function coercePlans(data: unknown): PlanRow[] {
  if (!Array.isArray(data)) {
    return [];
  }

  return data.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const row = item as Record<string, unknown>;
    return {
      id: String(row.id ?? ""),
      user_id: String(row.user_id ?? ""),
      original_name: String(row.original_name ?? "Untitled plan"),
      file_path: String(row.file_path ?? ""),
      extracted_text: row.extracted_text ? String(row.extracted_text) : null,
      extracted_budget: parseBudgetLines(row.extracted_budget),
      created_at: String(row.created_at ?? ""),
    };
  });
}

function coerceSpendEntries(data: unknown): SpendEntryRow[] {
  if (!Array.isArray(data)) {
    return [];
  }

  return data.flatMap((item) => {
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

function coerceReports(data: unknown): ReportListRow[] {
  if (!Array.isArray(data)) {
    return [];
  }

  return data.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const row = item as Record<string, unknown>;

    return {
      id: String(row.id ?? ""),
      plan_id: String(row.plan_id ?? ""),
      created_at: String(row.created_at ?? ""),
    };
  });
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const params = await searchParams;
  const error = firstParam(params, "error");
  const success = firstParam(params, "success");

  const [plansResult, spendResult, reportsResult] = await Promise.all([
    supabase.from("plans").select("*").order("created_at", { ascending: false }),
    supabase.from("spend_entries").select("*").order("spent_on", { ascending: false }),
    supabase.from("reports").select("id, plan_id, created_at").order("created_at", { ascending: false }),
  ]);

  const plans = coercePlans(plansResult.data);
  const spendEntries = coerceSpendEntries(spendResult.data);
  const reports = coerceReports(reportsResult.data);

  const spendByPlan = new Map<string, SpendEntryRow[]>();
  for (const entry of spendEntries) {
    const group = spendByPlan.get(entry.plan_id);
    if (group) {
      group.push(entry);
    } else {
      spendByPlan.set(entry.plan_id, [entry]);
    }
  }

  const reportsByPlan = new Map<string, ReportListRow[]>();
  for (const report of reports) {
    const group = reportsByPlan.get(report.plan_id);
    if (group) {
      group.push(report);
    } else {
      reportsByPlan.set(report.plan_id, [report]);
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-8">
      <AppShellHeader email={user.email} isAdmin={isAdminUser(user)} />

      {error ? <p className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</p> : null}
      {success ? <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{success}</p> : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">1. Upload NDIS Plan PDF</h2>
        <p className="mt-1 text-sm text-slate-600">
          Upload a participant plan. The app stores the source PDF securely in Supabase Storage and extracts budget lines.
        </p>
        <form action={uploadPlanAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="grid flex-1 gap-1 text-sm text-slate-700">
            Plan PDF
            <input
              name="planPdf"
              type="file"
              required
              accept="application/pdf"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <SubmitButton
            label="Upload and Extract"
            pendingLabel="Processing PDF..."
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
          />
        </form>
      </section>

      <section className="mt-6 grid gap-5">
        {plans.length === 0 ? (
          <article className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-600">
            No plan uploaded yet. Start with the upload form above.
          </article>
        ) : null}

        {plans.map((plan) => {
          const budgetLines = parseBudgetLines(plan.extracted_budget);
          const planSpend = spendByPlan.get(plan.id) ?? [];
          const planReports = reportsByPlan.get(plan.id) ?? [];

          return (
            <article key={plan.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{plan.original_name}</h3>
                  <p className="text-xs text-slate-500">
                    Uploaded {new Date(plan.created_at).toLocaleString("en-AU")} | {budgetLines.length} budget line(s)
                  </p>
                </div>

                <form action={generateReportAction}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <SubmitButton
                    label="Generate AI Report"
                    pendingLabel="Generating report..."
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
                  />
                </form>
              </div>

              <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h4 className="text-sm font-semibold text-slate-900">Extracted Budget</h4>
                  {budgetLines.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-600">No structured budget lines were detected from this PDF.</p>
                  ) : (
                    <div className="mt-2 overflow-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="text-xs uppercase tracking-wide text-slate-500">
                            <th className="pb-2">Category</th>
                            <th className="pb-2 text-right">Allocated (AUD)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {budgetLines.map((line) => (
                            <tr key={`${plan.id}-${line.category}`} className="border-t border-slate-200 text-slate-700">
                              <td className="py-2 pr-2">{line.category}</td>
                              <td className="py-2 text-right">{line.allocated.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h4 className="text-sm font-semibold text-slate-900">2. Add Spend Entry</h4>
                  <form action={addSpendEntryAction} className="mt-3 grid gap-2 text-sm">
                    <input type="hidden" name="planId" value={plan.id} />
                    <label className="grid gap-1">
                      Category
                      <input
                        name="category"
                        required
                        placeholder="Core Supports"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500"
                      />
                    </label>
                    <label className="grid gap-1">
                      Description
                      <input
                        name="description"
                        required
                        placeholder="Support worker shift"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="grid gap-1">
                        Amount (AUD)
                        <input
                          name="amount"
                          required
                          min="0"
                          step="0.01"
                          type="number"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500"
                        />
                      </label>
                      <label className="grid gap-1">
                        Spend date
                        <input
                          name="spentOn"
                          required
                          type="date"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500"
                        />
                      </label>
                    </div>
                    <SubmitButton
                      label="Save Spend"
                      pendingLabel="Saving..."
                      className="mt-1 rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 transition hover:bg-slate-100"
                    />
                  </form>
                </section>
              </div>

              <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="text-sm font-semibold text-slate-900">3. Spend Entries</h4>
                {planSpend.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-600">No spend entries logged yet for this plan.</p>
                ) : (
                  <div className="mt-2 overflow-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="text-xs uppercase tracking-wide text-slate-500">
                          <th className="pb-2">Date</th>
                          <th className="pb-2">Category</th>
                          <th className="pb-2">Description</th>
                          <th className="pb-2 text-right">Amount</th>
                          <th className="pb-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planSpend.map((entry) => (
                          <tr key={entry.id} className="border-t border-slate-200 text-slate-700">
                            <td className="py-2">{entry.spent_on}</td>
                            <td className="py-2">{entry.category}</td>
                            <td className="py-2">{entry.description}</td>
                            <td className="py-2 text-right">{entry.amount.toFixed(2)}</td>
                            <td className="py-2 text-right">
                              <form action={deleteSpendEntryAction}>
                                <input type="hidden" name="spendId" value={entry.id} />
                                <SubmitButton
                                  label="Delete"
                                  pendingLabel="Removing..."
                                  className="rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                                />
                              </form>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="text-sm font-semibold text-slate-900">Generated Reports</h4>
                {planReports.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-600">No report generated for this plan yet.</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {planReports.map((report) => (
                      <li key={report.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                        <Link href={`/reports/${report.id}`} className="font-medium text-slate-800 underline underline-offset-4">
                          View report {report.id.slice(0, 8)}
                        </Link>
                        <span className="ml-2 text-xs text-slate-500">
                          {new Date(report.created_at).toLocaleString("en-AU")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </article>
          );
        })}
      </section>
    </main>
  );
}
