export interface BudgetLine {
  category: string;
  allocated: number;
  notes?: string;
}

export interface PlanRow {
  id: string;
  user_id: string;
  original_name: string;
  file_path: string;
  extracted_text: string | null;
  extracted_budget: BudgetLine[] | null;
  created_at: string;
}

export interface SpendEntryRow {
  id: string;
  plan_id: string;
  user_id: string;
  category: string;
  description: string;
  amount: number;
  spent_on: string;
  created_at: string;
}

export interface CategoryTotals {
  category: string;
  allocated: number;
  spent: number;
  remaining: number;
}

export interface ReportTotals {
  allocated_total: number;
  spent_total: number;
  remaining_total: number;
  categories: CategoryTotals[];
}

export interface AiReport {
  executive_summary: string;
  key_findings: string[];
  risks: string[];
  recommendations: string[];
  participant_friendly_summary: string;
}

export interface ReportRow {
  id: string;
  user_id: string;
  plan_id: string;
  ai_report: AiReport;
  totals: ReportTotals;
  created_at: string;
}
