import OpenAI from "openai";
import { z } from "zod";

import { getOpenAiConfig } from "@/lib/env";
import {
  BUDGET_EXTRACTION_SYSTEM_PROMPT,
  REPORT_GENERATION_SYSTEM_PROMPT,
  REPORT_TASK_PROMPT,
} from "@/lib/prompt-templates";
import type { AiReport, BudgetLine, ReportTotals, SpendEntryRow } from "@/lib/types";

const budgetExtractionSchema = z.array(
  z.object({
    category: z.string().min(1),
    allocated: z.number().nonnegative(),
    notes: z.string().optional(),
  }),
);

const aiReportSchema = z.object({
  executive_summary: z.string().min(1),
  key_findings: z.array(z.string().min(1)).min(1),
  risks: z.array(z.string().min(1)).min(1),
  recommendations: z.array(z.string().min(1)).min(1),
  participant_friendly_summary: z.string().min(1),
});

function parseJsonFromResponse(raw: string) {
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```json\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]);
    }

    const firstBrace = raw.indexOf("{");
    const lastBrace = raw.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(raw.slice(firstBrace, lastBrace + 1));
    }

    throw new Error("Could not parse JSON from model response");
  }
}

function parseJsonArrayFromResponse(raw: string) {
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```json\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]);
    }

    const firstBracket = raw.indexOf("[");
    const lastBracket = raw.lastIndexOf("]");
    if (firstBracket >= 0 && lastBracket > firstBracket) {
      return JSON.parse(raw.slice(firstBracket, lastBracket + 1));
    }

    throw new Error("Could not parse JSON array from model response");
  }
}

function getClient() {
  const { apiKey } = getOpenAiConfig();
  if (!apiKey) {
    return null;
  }

  return new OpenAI({ apiKey });
}

export async function refineBudgetLinesWithOpenAI(rawPdfText: string, fallbackLines: BudgetLine[]) {
  const client = getClient();
  if (!client) {
    return fallbackLines;
  }

  const { model } = getOpenAiConfig();

  try {
    const response = await client.responses.create({
      model,
      input: [
        {
          role: "system",
          content: BUDGET_EXTRACTION_SYSTEM_PROMPT,
        },
        {
          role: "user",
          content: `Extract budget lines from this plan text. Keep only lines with explicit allocation values.\n\n${rawPdfText.slice(0, 20000)}`,
        },
      ],
    });

    const outputText = response.output_text?.trim();
    if (!outputText) {
      return fallbackLines;
    }

    const parsed = budgetExtractionSchema.safeParse(parseJsonArrayFromResponse(outputText));
    if (!parsed.success || parsed.data.length === 0) {
      return fallbackLines;
    }

    return parsed.data.slice(0, 40).map((line) => ({
      category: line.category.trim(),
      allocated: Number(line.allocated.toFixed(2)),
      notes: line.notes,
    }));
  } catch {
    return fallbackLines;
  }
}

type GenerateReportInput = {
  planName: string;
  budgetLines: BudgetLine[];
  spendEntries: SpendEntryRow[];
  totals: ReportTotals;
};

function fallbackReport(input: GenerateReportInput): AiReport {
  const topOverspend = input.totals.categories
    .filter((item) => item.remaining < 0)
    .sort((a, b) => a.remaining - b.remaining)
    .slice(0, 2)
    .map((item) => `${item.category} is overspent by AUD ${Math.abs(item.remaining).toFixed(2)}`);

  const topRemaining = input.totals.categories
    .filter((item) => item.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 2)
    .map((item) => `${item.category} has AUD ${item.remaining.toFixed(2)} remaining`);

  const findings = [
    `Allocated budget is AUD ${input.totals.allocated_total.toFixed(2)} for ${input.planName}.`,
    `Recorded spend is AUD ${input.totals.spent_total.toFixed(2)} across ${input.spendEntries.length} entries.`,
    `Current balance is AUD ${input.totals.remaining_total.toFixed(2)}.`,
  ];

  return {
    executive_summary:
      "This prototype summary was generated without an OpenAI API key. Connect OPENAI_API_KEY to receive richer narrative analysis.",
    key_findings: findings,
    risks: topOverspend.length > 0 ? topOverspend : ["No overspend was detected in current entries."],
    recommendations: [
      ...topRemaining,
      "Track spend weekly and map each entry to the closest NDIS budget category.",
      "Use the generated report for internal reviews before sharing with participants or coordinators.",
    ],
    participant_friendly_summary:
      "Your plan spending is being tracked and compared against each budget category. The report shows what has been used and what is still available.",
  };
}

export async function generateAiReport(input: GenerateReportInput): Promise<AiReport> {
  const client = getClient();
  if (!client) {
    return fallbackReport(input);
  }

  const { model } = getOpenAiConfig();

  try {
    const response = await client.responses.create({
      model,
      input: [
        {
          role: "system",
          content: REPORT_GENERATION_SYSTEM_PROMPT,
        },
        {
          role: "user",
          content: JSON.stringify(
            {
              task: REPORT_TASK_PROMPT,
              plan_name: input.planName,
              totals: input.totals,
              budget_lines: input.budgetLines,
              spend_entries: input.spendEntries,
            },
            null,
            2,
          ),
        },
      ],
    });

    const outputText = response.output_text?.trim();
    if (!outputText) {
      return fallbackReport(input);
    }

    const parsed = aiReportSchema.safeParse(parseJsonFromResponse(outputText));
    if (!parsed.success) {
      return fallbackReport(input);
    }

    return parsed.data;
  } catch {
    return fallbackReport(input);
  }
}
