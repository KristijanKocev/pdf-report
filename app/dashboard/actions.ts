"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { calculateTotals, extractBudgetLinesFromText, parseBudgetLines } from "@/lib/budget";
import { getPlansBucket } from "@/lib/env";
import { generateAiReport, refineBudgetLinesWithOpenAI } from "@/lib/openai";
import { parsePdfText } from "@/lib/pdf";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PlanRow, SpendEntryRow } from "@/lib/types";

const planIdSchema = z.object({
  planId: z.uuid("Invalid plan selected"),
});

const spendSchema = z.object({
  planId: z.uuid("Invalid plan selected"),
  category: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(300),
  amount: z.coerce.number().positive().max(1_000_000),
  spentOn: z.string().min(1),
});

const deleteSpendSchema = z.object({
  spendId: z.uuid("Invalid spend entry"),
});

function redirectToDashboard(params: { error?: string; success?: string }): never {
  const search = new URLSearchParams();
  if (params.error) {
    search.set("error", params.error);
  }
  if (params.success) {
    search.set("success", params.success);
  }

  const query = search.toString();
  redirect(query ? `/dashboard?${query}` : "/dashboard");
}

function coerceSpendRows(data: unknown): SpendEntryRow[] {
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

export async function uploadPlanAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();

  const file = formData.get("planPdf");
  if (!(file instanceof File)) {
    redirectToDashboard({ error: "Please attach a PDF file." });
  }

  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    redirectToDashboard({ error: "Only PDF uploads are supported." });
  }

  if (file.size > 10 * 1024 * 1024) {
    redirectToDashboard({ error: "PDF is too large. Keep files under 10MB for this MVP." });
  }

  const fileBuffer = Buffer.from(await file.arrayBuffer());
  const parsedPdf = await parsePdfText(fileBuffer);

  const heuristicBudgetLines = extractBudgetLinesFromText(parsedPdf.text);
  const refinedBudgetLines = await refineBudgetLinesWithOpenAI(parsedPdf.text, heuristicBudgetLines);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
  const storagePath = `${user.id}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(getPlansBucket())
    .upload(storagePath, fileBuffer, { contentType: "application/pdf", upsert: false });

  if (uploadError) {
    redirectToDashboard({ error: `Upload failed: ${uploadError.message}` });
  }

  const { error: insertError } = await supabase.from("plans").insert({
    user_id: user.id,
    original_name: file.name,
    file_path: storagePath,
    extracted_text: parsedPdf.text.slice(0, 120_000),
    extracted_budget: refinedBudgetLines,
  });

  if (insertError) {
    redirectToDashboard({ error: `Could not save extracted data: ${insertError.message}` });
  }

  revalidatePath("/dashboard");
  redirectToDashboard({ success: `Plan uploaded. Extracted ${refinedBudgetLines.length} budget line(s).` });
}

export async function addSpendEntryAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();

  const parsed = spendSchema.safeParse({
    planId: formData.get("planId"),
    category: formData.get("category"),
    description: formData.get("description"),
    amount: formData.get("amount"),
    spentOn: formData.get("spentOn"),
  });

  if (!parsed.success) {
    redirectToDashboard({ error: parsed.error.issues[0]?.message ?? "Invalid spend data" });
  }

  const { error } = await supabase.from("spend_entries").insert({
    user_id: user.id,
    plan_id: parsed.data.planId,
    category: parsed.data.category,
    description: parsed.data.description,
    amount: Number(parsed.data.amount.toFixed(2)),
    spent_on: parsed.data.spentOn,
  });

  if (error) {
    redirectToDashboard({ error: `Could not add spend entry: ${error.message}` });
  }

  revalidatePath("/dashboard");
  redirectToDashboard({ success: "Spend entry added." });
}

export async function deleteSpendEntryAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();

  const parsed = deleteSpendSchema.safeParse({
    spendId: formData.get("spendId"),
  });

  if (!parsed.success) {
    redirectToDashboard({ error: parsed.error.issues[0]?.message ?? "Invalid entry selected" });
  }

  const { error } = await supabase.from("spend_entries").delete().eq("id", parsed.data.spendId).eq("user_id", user.id);

  if (error) {
    redirectToDashboard({ error: `Could not delete spend entry: ${error.message}` });
  }

  revalidatePath("/dashboard");
  redirectToDashboard({ success: "Spend entry removed." });
}

export async function generateReportAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();

  const parsed = planIdSchema.safeParse({
    planId: formData.get("planId"),
  });

  if (!parsed.success) {
    redirectToDashboard({ error: parsed.error.issues[0]?.message ?? "Invalid plan selected" });
  }

  const { data: plan, error: planError } = await supabase
    .from("plans")
    .select("*")
    .eq("id", parsed.data.planId)
    .eq("user_id", user.id)
    .single<PlanRow>();

  if (planError || !plan) {
    redirectToDashboard({ error: "Could not load plan details for report generation." });
  }

  const { data: spendRows, error: spendError } = await supabase
    .from("spend_entries")
    .select("*")
    .eq("plan_id", plan.id)
    .eq("user_id", user.id)
    .order("spent_on", { ascending: false });

  if (spendError) {
    redirectToDashboard({ error: `Could not load spend entries: ${spendError.message}` });
  }

  const spendEntries = coerceSpendRows(spendRows);
  const budgetLines = parseBudgetLines(plan.extracted_budget);
  const totals = calculateTotals(budgetLines, spendEntries);
  const aiReport = await generateAiReport({
    planName: plan.original_name,
    budgetLines,
    spendEntries,
    totals,
  });

  const { data: report, error: reportError } = await supabase
    .from("reports")
    .insert({
      user_id: user.id,
      plan_id: plan.id,
      ai_report: aiReport,
      totals,
    })
    .select("id")
    .single<{ id: string }>();

  if (reportError || !report) {
    redirectToDashboard({ error: `Could not save generated report: ${reportError?.message ?? "unknown error"}` });
  }

  revalidatePath("/dashboard");
  revalidatePath(`/reports/${report.id}`);
  redirect(`/reports/${report.id}?success=Report%20generated`);
}
