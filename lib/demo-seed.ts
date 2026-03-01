export type DemoBudgetLine = {
  category: string;
  allocated: number;
};

export type DemoPlan = {
  id: string;
  participantName: string;
  ndisNumber: string;
  fileName: string;
  uploadedAt: string;
  budgetLines: DemoBudgetLine[];
};

export type DemoSpendEntry = {
  id: string;
  planId: string;
  category: string;
  description: string;
  amount: number;
  spentOn: string;
};

export type DemoCategoryTotal = {
  category: string;
  allocated: number;
  spent: number;
  remaining: number;
};

export type DemoTotals = {
  allocatedTotal: number;
  spentTotal: number;
  remainingTotal: number;
  categories: DemoCategoryTotal[];
};

export type DemoAiReport = {
  executiveSummary: string;
  keyFindings: string[];
  risks: string[];
  recommendations: string[];
  participantSummary: string;
};

export type DemoReport = {
  id: string;
  planId: string;
  generatedAt: string;
  ai: DemoAiReport;
  totals: DemoTotals;
};

export const demoCredentials = {
  email: "demo@ndis-mvp.app",
  password: "DemoPass123!",
};

const seededPlans: DemoPlan[] = [
  {
    id: "plan-seed-001",
    participantName: "Olivia Martin",
    ndisNumber: "4300 7281 91",
    fileName: "Olivia-Martin-Plan-2025.pdf",
    uploadedAt: "2026-02-14T10:22:00.000Z",
    budgetLines: [
      { category: "Core Supports", allocated: 32400 },
      { category: "Capacity Building", allocated: 16850 },
      { category: "Capital Supports", allocated: 7400 },
    ],
  },
  {
    id: "plan-seed-002",
    participantName: "Liam Peterson",
    ndisNumber: "4300 9147 35",
    fileName: "Liam-Peterson-Plan-2025.pdf",
    uploadedAt: "2026-02-20T08:35:00.000Z",
    budgetLines: [
      { category: "Core Supports", allocated: 28900 },
      { category: "Capacity Building", allocated: 11200 },
      { category: "Capital Supports", allocated: 6300 },
    ],
  },
];

const seededSpendEntries: DemoSpendEntry[] = [
  {
    id: "spend-seed-001",
    planId: "plan-seed-001",
    category: "Core Supports",
    description: "Support worker shifts (weekly)",
    amount: 4200,
    spentOn: "2026-02-03",
  },
  {
    id: "spend-seed-002",
    planId: "plan-seed-001",
    category: "Capacity Building",
    description: "Therapy sessions",
    amount: 2100,
    spentOn: "2026-02-09",
  },
  {
    id: "spend-seed-003",
    planId: "plan-seed-001",
    category: "Core Supports",
    description: "Community access supports",
    amount: 1650,
    spentOn: "2026-02-16",
  },
  {
    id: "spend-seed-004",
    planId: "plan-seed-002",
    category: "Capital Supports",
    description: "Assistive equipment purchase",
    amount: 1900,
    spentOn: "2026-02-13",
  },
];

const uploadTemplates = [
  {
    participantName: "Ava Thompson",
    ndisNumber: "4300 6617 42",
    budgetLines: [
      { category: "Core Supports", allocated: 30150 },
      { category: "Capacity Building", allocated: 14700 },
      { category: "Capital Supports", allocated: 5200 },
    ],
  },
  {
    participantName: "Noah Bennett",
    ndisNumber: "4300 5831 09",
    budgetLines: [
      { category: "Core Supports", allocated: 27300 },
      { category: "Capacity Building", allocated: 10200 },
      { category: "Capital Supports", allocated: 8100 },
    ],
  },
];

function toMoney(value: number) {
  return Number(value.toFixed(2));
}

export function cloneDemoPlans() {
  return seededPlans.map((plan) => ({
    ...plan,
    budgetLines: plan.budgetLines.map((line) => ({ ...line })),
  }));
}

export function cloneDemoSpendEntries() {
  return seededSpendEntries.map((entry) => ({ ...entry }));
}

export function getUploadTemplate(index: number) {
  return uploadTemplates[index % uploadTemplates.length];
}

export function computeDemoTotals(budgetLines: DemoBudgetLine[], spendEntries: DemoSpendEntry[]): DemoTotals {
  const totalsMap = new Map<string, DemoCategoryTotal>();

  for (const line of budgetLines) {
    totalsMap.set(line.category.toLowerCase(), {
      category: line.category,
      allocated: toMoney(line.allocated),
      spent: 0,
      remaining: toMoney(line.allocated),
    });
  }

  for (const spend of spendEntries) {
    const key = spend.category.toLowerCase();
    const existing = totalsMap.get(key);

    if (existing) {
      existing.spent = toMoney(existing.spent + spend.amount);
      existing.remaining = toMoney(existing.allocated - existing.spent);
      continue;
    }

    totalsMap.set(key, {
      category: spend.category,
      allocated: 0,
      spent: toMoney(spend.amount),
      remaining: toMoney(-spend.amount),
    });
  }

  const categories = Array.from(totalsMap.values()).sort((a, b) => b.allocated - a.allocated);
  const allocatedTotal = toMoney(categories.reduce((sum, item) => sum + item.allocated, 0));
  const spentTotal = toMoney(categories.reduce((sum, item) => sum + item.spent, 0));

  return {
    allocatedTotal,
    spentTotal,
    remainingTotal: toMoney(allocatedTotal - spentTotal),
    categories,
  };
}

export function buildDemoAiReport(
  plan: DemoPlan,
  totals: DemoTotals,
  spendEntries: DemoSpendEntry[],
): DemoAiReport {
  const overspend = totals.categories
    .filter((category) => category.remaining < 0)
    .sort((a, b) => a.remaining - b.remaining)
    .slice(0, 2)
    .map((category) => `${category.category} is over budget by AUD ${Math.abs(category.remaining).toFixed(2)}.`);

  const strongestBalance = totals.categories
    .filter((category) => category.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 2)
    .map((category) => `${category.category} still has AUD ${category.remaining.toFixed(2)} available.`);

  return {
    executiveSummary:
      "Prototype summary: this workflow converts an NDIS plan PDF into structured budget tracking, highlights spend position by category, and prepares a shareable report for coordinators and stakeholders.",
    keyFindings: [
      `${plan.participantName}'s plan budget totals AUD ${totals.allocatedTotal.toFixed(2)} across ${plan.budgetLines.length} key support categories.`,
      `Recorded spend to date is AUD ${totals.spentTotal.toFixed(2)} from ${spendEntries.length} captured transactions.`,
      `Current available balance is AUD ${totals.remainingTotal.toFixed(2)}, ready for ongoing month-by-month monitoring.`,
    ],
    risks: overspend.length > 0 ? overspend : ["No overspend is currently detected in the captured entries."],
    recommendations: [
      ...strongestBalance,
      "Review spend weekly with support coordinators to prevent late-cycle budget pressure.",
      "Maintain consistent category tagging to improve reporting quality and handover confidence.",
    ],
    participantSummary:
      "This report clearly shows what has been allocated, what has been spent, and what remains so participants and providers can make confident funding decisions.",
  };
}

export function createSeedDemoReports(plans: DemoPlan[], spendEntries: DemoSpendEntry[]): DemoReport[] {
  if (plans.length === 0) {
    return [];
  }

  const firstPlan = plans[0];
  const relevantEntries = spendEntries.filter((entry) => entry.planId === firstPlan.id);
  const totals = computeDemoTotals(firstPlan.budgetLines, relevantEntries);

  return [
    {
      id: "report-seed-001",
      planId: firstPlan.id,
      generatedAt: "2026-02-22T07:45:00.000Z",
      ai: buildDemoAiReport(firstPlan, totals, relevantEntries),
      totals,
    },
  ];
}
