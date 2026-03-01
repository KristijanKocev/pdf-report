import { NextResponse } from "next/server";

import { generateReportPdf } from "@/lib/pdf";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AiReport, ReportTotals, SpendEntryRow } from "@/lib/types";

export const runtime = "nodejs";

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
    participant_friendly_summary: String(row.participant_friendly_summary ?? "No participant summary available."),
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

export async function GET(_request: Request, context: { params: Promise<{ reportId: string }> }) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { reportId } = await context.params;

  const { data: reportRow, error: reportError } = await supabase
    .from("reports")
    .select("*")
    .eq("id", reportId)
    .eq("user_id", user.id)
    .single();

  if (reportError || !reportRow) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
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

  const pdfBytes = await generateReportPdf({
    reportId,
    planName: planRow?.original_name ?? "NDIS Plan",
    createdAt: String(reportRow.created_at ?? new Date().toISOString()),
    totals,
    aiReport,
    spendEntries,
  });

  const filename = `ndis-report-${reportId}.pdf`;

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename=\"${filename}\"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
