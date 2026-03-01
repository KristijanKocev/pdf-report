import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PDFParse } from "pdf-parse";

import type { AiReport, ReportTotals, SpendEntryRow } from "@/lib/types";

export async function parsePdfText(buffer: Buffer) {
  const parser = new PDFParse({ data: buffer });

  try {
    const parsed = await parser.getText();

    return {
      text: parsed.text ?? "",
      pageCount: parsed.total ?? parsed.pages.length,
    };
  } finally {
    await parser.destroy();
  }
}

type ReportPdfInput = {
  reportId: string;
  planName: string;
  createdAt: string;
  totals: ReportTotals;
  aiReport: AiReport;
  spendEntries: SpendEntryRow[];
};

function wrapText(text: string, maxWidth: number, fontSize: number, widthOfText: (value: string) => number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (widthOfText(next) <= maxWidth) {
      current = next;
      continue;
    }

    if (current) {
      lines.push(current);
    }

    if (widthOfText(word) <= maxWidth) {
      current = word;
      continue;
    }

    const chars = word.split("");
    let chunk = "";
    for (const char of chars) {
      const test = `${chunk}${char}`;
      if (widthOfText(test) <= maxWidth) {
        chunk = test;
      } else {
        if (chunk) {
          lines.push(chunk);
        }
        chunk = char;
      }
    }
    current = chunk;
  }

  if (current) {
    lines.push(current);
  }

  if (lines.length === 0) {
    return [""];
  }

  return lines;
}

export async function generateReportPdf(input: ReportPdfInput) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  let page = doc.addPage([595.28, 841.89]);
  const margin = 48;
  const width = page.getWidth() - margin * 2;
  const titleSize = 18;
  const headingSize = 13;
  const textSize = 10;
  const lineHeight = 14;
  const headingColor = rgb(0.12, 0.2, 0.44);
  const textColor = rgb(0.08, 0.08, 0.08);
  let y = page.getHeight() - margin;

  const ensureRoom = (needed = lineHeight) => {
    if (y - needed >= margin) {
      return;
    }

    page = doc.addPage([595.28, 841.89]);
    y = page.getHeight() - margin;
  };

  const drawLine = (text: string, opts?: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb> }) => {
    const size = opts?.size ?? textSize;
    const usedFont = opts?.bold ? boldFont : font;
    const color = opts?.color ?? textColor;

    ensureRoom(size + 4);
    page.drawText(text, {
      x: margin,
      y,
      size,
      font: usedFont,
      color,
    });
    y -= size + 4;
  };

  const drawParagraph = (text: string, opts?: { bold?: boolean; size?: number }) => {
    const size = opts?.size ?? textSize;
    const usedFont = opts?.bold ? boldFont : font;
    const lines = wrapText(text, width, size, (value) => usedFont.widthOfTextAtSize(value, size));

    for (const line of lines) {
      drawLine(line, { bold: opts?.bold, size });
    }
    y -= 4;
  };

  drawLine("NDIS Plan Spend Review", { bold: true, size: titleSize, color: headingColor });
  drawLine(`Report ID: ${input.reportId}`);
  drawLine(`Plan: ${input.planName}`);
  drawLine(`Generated: ${new Date(input.createdAt).toLocaleString("en-AU")}`);
  y -= 10;

  drawLine("Executive Summary", { bold: true, size: headingSize, color: headingColor });
  drawParagraph(input.aiReport.executive_summary);

  drawLine("Budget Totals", { bold: true, size: headingSize, color: headingColor });
  drawLine(`Allocated: AUD ${input.totals.allocated_total.toFixed(2)}`);
  drawLine(`Spent: AUD ${input.totals.spent_total.toFixed(2)}`);
  drawLine(`Remaining: AUD ${input.totals.remaining_total.toFixed(2)}`);
  y -= 6;

  drawLine("Category Breakdown", { bold: true, size: headingSize, color: headingColor });
  for (const category of input.totals.categories) {
    drawParagraph(
      `${category.category}: Allocated AUD ${category.allocated.toFixed(2)} | Spent AUD ${category.spent.toFixed(2)} | Remaining AUD ${category.remaining.toFixed(2)}`,
    );
  }

  drawLine("Key Findings", { bold: true, size: headingSize, color: headingColor });
  for (const finding of input.aiReport.key_findings) {
    drawParagraph(`- ${finding}`);
  }

  drawLine("Risks", { bold: true, size: headingSize, color: headingColor });
  for (const risk of input.aiReport.risks) {
    drawParagraph(`- ${risk}`);
  }

  drawLine("Recommendations", { bold: true, size: headingSize, color: headingColor });
  for (const recommendation of input.aiReport.recommendations) {
    drawParagraph(`- ${recommendation}`);
  }

  drawLine("Participant-Friendly Summary", { bold: true, size: headingSize, color: headingColor });
  drawParagraph(input.aiReport.participant_friendly_summary);

  drawLine("Recent Spend Entries", { bold: true, size: headingSize, color: headingColor });
  const recent = input.spendEntries.slice(0, 25);
  if (recent.length === 0) {
    drawLine("No spend entries recorded for this plan.");
  } else {
    for (const entry of recent) {
      drawParagraph(
        `${entry.spent_on} | ${entry.category} | ${entry.description} | AUD ${entry.amount.toFixed(2)}`,
      );
    }
  }

  return doc.save();
}
