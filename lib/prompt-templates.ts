export const BUDGET_EXTRACTION_SYSTEM_PROMPT =
  "You extract structured NDIS budget lines from text. Return only JSON array with category, allocated, optional notes.";

export const REPORT_GENERATION_SYSTEM_PROMPT =
  "You are an NDIS reporting assistant. Return only valid JSON with keys: executive_summary, key_findings, risks, recommendations, participant_friendly_summary.";

// Replace this string with the exact workflow instructions/templates supplied by the project owner.
export const REPORT_TASK_PROMPT = "Generate a concise NDIS spend review report.";
