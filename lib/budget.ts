import { z } from "zod";

import type { BudgetLine, CategoryTotals, ReportTotals, SpendEntryRow } from "@/lib/types";

const budgetLineSchema = z.object({
  category: z.string().min(1),
  allocated: z.number().finite(),
  notes: z.string().optional(),
});

function parseCurrency(value: string) {
  const cleaned = value.replace(/[^\d.-]/g, "");
  const amount = Number.parseFloat(cleaned);

  if (!Number.isFinite(amount)) {
    return null;
  }

  return Number(amount.toFixed(2));
}

function normalizeCategory(category: string) {
  return category
    .replace(/\s+/g, " ")
    .replace(/[:|]/g, "")
    .trim();
}

export function parseBudgetLines(value: unknown): BudgetLine[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((line) => {
    const parsed = budgetLineSchema.safeParse(line);
    if (!parsed.success) {
      return [];
    }

    return {
      category: normalizeCategory(parsed.data.category),
      allocated: Number(parsed.data.allocated.toFixed(2)),
      notes: parsed.data.notes,
    };
  });
}

export function extractBudgetLinesFromText(text: string): BudgetLine[] {
  const rows: BudgetLine[] = [];
  const seen = new Set<string>();

  const budgetRegex =
    /([A-Za-z][A-Za-z0-9 &'(),/.-]{2,})\s+(?:\$\s*)?([0-9]{1,3}(?:,[0-9]{3})*(?:\.\d{2})?|[0-9]+(?:\.\d{2})?)/g;

  for (const line of text.split(/\r?\n/)) {
    const compact = line.trim();
    if (!compact) {
      continue;
    }

    const lowered = compact.toLowerCase();
    if (
      !lowered.includes("budget") &&
      !lowered.includes("fund") &&
      !lowered.includes("support") &&
      !lowered.includes("capacity") &&
      !lowered.includes("capital")
    ) {
      continue;
    }

    budgetRegex.lastIndex = 0;
    let match = budgetRegex.exec(compact);

    while (match) {
      const category = normalizeCategory(match[1] ?? "");
      const allocated = parseCurrency(match[2] ?? "");

      if (category && allocated !== null) {
        const key = category.toLowerCase();
        if (!seen.has(key)) {
          rows.push({ category, allocated });
          seen.add(key);
        }
      }

      match = budgetRegex.exec(compact);
    }
  }

  return rows.slice(0, 40);
}

export function calculateTotals(budgetLines: BudgetLine[], spendEntries: SpendEntryRow[]): ReportTotals {
  const categoryMap = new Map<string, CategoryTotals>();

  for (const line of budgetLines) {
    const key = line.category.toLowerCase();
    categoryMap.set(key, {
      category: line.category,
      allocated: Number(line.allocated.toFixed(2)),
      spent: 0,
      remaining: Number(line.allocated.toFixed(2)),
    });
  }

  for (const spend of spendEntries) {
    const key = spend.category.toLowerCase();
    const existing = categoryMap.get(key);
    if (existing) {
      existing.spent = Number((existing.spent + spend.amount).toFixed(2));
      existing.remaining = Number((existing.allocated - existing.spent).toFixed(2));
      continue;
    }

    categoryMap.set(key, {
      category: spend.category,
      allocated: 0,
      spent: Number(spend.amount.toFixed(2)),
      remaining: Number((-spend.amount).toFixed(2)),
    });
  }

  const categories = Array.from(categoryMap.values()).sort((a, b) => b.allocated - a.allocated);
  const allocatedTotal = Number(categories.reduce((sum, item) => sum + item.allocated, 0).toFixed(2));
  const spentTotal = Number(categories.reduce((sum, item) => sum + item.spent, 0).toFixed(2));

  return {
    allocated_total: allocatedTotal,
    spent_total: spentTotal,
    remaining_total: Number((allocatedTotal - spentTotal).toFixed(2)),
    categories,
  };
}
