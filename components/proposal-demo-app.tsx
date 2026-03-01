"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Toaster, toast } from "sonner";

import {
  buildDemoAiReport,
  computeDemoTotals,
  demoCredentials,
  getUploadTemplate,
  type DemoPlan,
  type DemoReport,
  type DemoSpendEntry,
} from "@/lib/demo-seed";

type DemoView = "dashboard" | "admin" | "script";
type DashboardPage = "intake" | "workspace";
type DemoEvent = {
  title: string;
  detail: string;
  timestamp: number;
};

function formatMoney(value: number) {
  return `AUD ${value.toFixed(2)}`;
}

function generateId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }

  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 6)}`;
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function ProposalDemoApp() {
  const [email, setEmail] = useState(demoCredentials.email);
  const [password, setPassword] = useState(demoCredentials.password);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [plans, setPlans] = useState<DemoPlan[]>([]);
  const [spendEntries, setSpendEntries] = useState<DemoSpendEntry[]>([]);
  const [reports, setReports] = useState<DemoReport[]>([]);

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [activeView, setActiveView] = useState<DemoView>("dashboard");
  const [dashboardPage, setDashboardPage] = useState<DashboardPage>("intake");
  const [notice, setNotice] = useState<string>(
    "Ready. This single-page prototype demonstrates the full NDIS MVP workflow end-to-end.",
  );
  const [recentEvent, setRecentEvent] = useState<DemoEvent>({
    title: "Scenario Loaded",
    detail: "No participant profiles created yet. Step 1 intake is ready.",
    timestamp: Date.now(),
  });

  const [isUploading, setIsUploading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const [spendCategory, setSpendCategory] = useState("Core Supports");
  const [spendDescription, setSpendDescription] = useState("Support worker shift");
  const [spendAmount, setSpendAmount] = useState("250.00");
  const [spendOn, setSpendOn] = useState("2026-02-26");

  const recordEvent = (title: string, detail: string) => {
    setRecentEvent({
      title,
      detail,
      timestamp: Date.now(),
    });
  };

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId],
  );

  const selectedEntries = useMemo(
    () => spendEntries.filter((entry) => entry.planId === selectedPlan?.id),
    [selectedPlan?.id, spendEntries],
  );

  const selectedTotals = useMemo(
    () => computeDemoTotals(selectedPlan?.budgetLines ?? [], selectedEntries),
    [selectedEntries, selectedPlan?.budgetLines],
  );

  const selectedReports = useMemo(
    () => reports.filter((report) => report.planId === selectedPlan?.id),
    [reports, selectedPlan?.id],
  );

  const latestReport = selectedReports[0] ?? null;
  const hasCustomerProfiles = plans.length > 0;
  const showIntakePage = dashboardPage === "intake" || !hasCustomerProfiles;

  const globalMetrics = useMemo(() => {
    const allocated = plans.reduce(
      (sum, plan) => sum + plan.budgetLines.reduce((lineSum, line) => lineSum + line.allocated, 0),
      0,
    );
    const spent = spendEntries.reduce((sum, entry) => sum + entry.amount, 0);

    return {
      plans: plans.length,
      spendEntries: spendEntries.length,
      reports: reports.length,
      allocated,
      spent,
      remaining: allocated - spent,
    };
  }, [plans, reports.length, spendEntries]);

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (email.toLowerCase().trim() !== demoCredentials.email || password !== demoCredentials.password) {
      setNotice("Preview access uses the pre-filled credentials shown on screen.");
      toast.error("Invalid preview credentials.");
      return;
    }

    setIsLoggedIn(true);
    setNotice("Prototype preview loaded: secure login, PDF processing, OpenAI reporting, and PDF export.");
    recordEvent("Secure Session Opened", "Client preview mode is active.");
    toast.success("Preview session opened.");
  };

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!(file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"))) {
      setNotice("Please upload a PDF plan file.");
      toast.error("Only PDF files are accepted for sample processing.");
      event.target.value = "";
      return;
    }

    setIsUploading(true);
    setNotice("Simulating secure plan upload, document parsing, and structured budget extraction...");
    const loadingToastId = toast.loading("Processing sample PDF...");

    try {
      await sleep(1100);

      const template = getUploadTemplate(plans.length);
      const newPlan: DemoPlan = {
        id: generateId("plan"),
        participantName: template.participantName,
        ndisNumber: template.ndisNumber,
        fileName: file.name,
        uploadedAt: new Date().toISOString(),
        budgetLines: template.budgetLines.map((line) => ({ ...line })),
      };

      setPlans((previous) => [newPlan, ...previous]);
      setSelectedPlanId(newPlan.id);
      setDashboardPage("workspace");
      setSpendCategory(newPlan.budgetLines[0]?.category ?? "Core Supports");
      setNotice(
        `Upload complete. ${newPlan.participantName} created and moved to workspace page (Step 2 onwards).`,
      );
      recordEvent(
        "New Participant Profile Created",
        `${newPlan.participantName} was created from ${file.name} with ${newPlan.budgetLines.length} extracted budget lines.`,
      );
      toast.success(`PDF processed and participant profile created: ${newPlan.participantName}.`, {
        id: loadingToastId,
      });
      event.target.value = "";
    } catch {
      toast.error("Sample PDF processing failed.", { id: loadingToastId });
      setNotice("Sample PDF processing failed. Please retry with another file.");
      recordEvent("Processing Error", "Sample PDF processing failed and no new profile was added.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddSpend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedPlan) {
      setNotice("Select a participant plan before adding spend.");
      return;
    }

    const amount = Number.parseFloat(spendAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice("Enter a valid spend amount above 0.");
      return;
    }

    const newEntry: DemoSpendEntry = {
      id: generateId("spend"),
      planId: selectedPlan.id,
      category: spendCategory.trim(),
      description: spendDescription.trim(),
      amount: Number(amount.toFixed(2)),
      spentOn: spendOn,
    };

    setSpendEntries((previous) => [newEntry, ...previous]);
    setSpendDescription("Support worker shift");
    setSpendAmount("250.00");
    setNotice("Spend entry saved to the participant record.");
    recordEvent(
      "Spend Entry Captured",
      `${newEntry.category} spend of ${formatMoney(newEntry.amount)} was added for ${selectedPlan.participantName}.`,
    );
    toast.success("Spend entry saved.");
  };

  const handleDeleteSpend = (spendId: string) => {
    setSpendEntries((previous) => previous.filter((entry) => entry.id !== spendId));
    setNotice("Spend entry removed from the record.");
    recordEvent("Spend Entry Removed", "A spend line was removed from the participant record.");
    toast.success("Spend entry removed.");
  };

  const openWorkspacePage = () => {
    if (!plans.length) {
      setNotice("Create a participant profile first by uploading a plan PDF.");
      return;
    }

    const firstPlan = plans[0];
    if (!selectedPlanId) {
      setSelectedPlanId(firstPlan.id);
    }
    setDashboardPage("workspace");
    setNotice("Workspace page opened. Steps 2-5 are available for the selected participant.");
    recordEvent("Workspace Opened", "Participant workspace is active.");
  };

  const openIntakePage = () => {
    setDashboardPage("intake");
    setNotice("Intake page opened. Upload a PDF to create another participant profile.");
    recordEvent("Intake Page Opened", "Step 1 intake is active.");
  };

  const handleGenerateReport = async () => {
    if (!selectedPlan) {
      setNotice("Select a participant plan first.");
      return;
    }

    setIsGenerating(true);
    setNotice("Simulating OpenAI analysis and assembling a formatted report...");
    await sleep(1400);

    const planEntries = spendEntries.filter((entry) => entry.planId === selectedPlan.id);
    const totals = computeDemoTotals(selectedPlan.budgetLines, planEntries);
    const ai = buildDemoAiReport(selectedPlan, totals, planEntries);
    const report: DemoReport = {
      id: generateId("report"),
      planId: selectedPlan.id,
      generatedAt: new Date().toISOString(),
      ai,
      totals,
    };

    setReports((previous) => [report, ...previous]);
    setIsGenerating(false);
    setNotice("Report generated. Download now to show the final client-ready PDF deliverable.");
    recordEvent(
      "OpenAI Report Generated",
      `A new report was generated for ${selectedPlan.participantName} with current budget and spend analysis.`,
    );
    toast.success("Report draft generated.");
  };

  const handleDownloadReport = async (report: DemoReport) => {
    const plan = plans.find((item) => item.id === report.planId);
    const entries = spendEntries.filter((entry) => entry.planId === report.planId).slice(0, 18);

    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    let page = pdfDoc.addPage([595.28, 841.89]);

    const margin = 44;
    const maxWidth = page.getWidth() - margin * 2;
    let y = page.getHeight() - margin;

    const nextPageIfNeeded = (need: number) => {
      if (y - need >= margin) {
        return;
      }

      page = pdfDoc.addPage([595.28, 841.89]);
      y = page.getHeight() - margin;
    };

    const drawLine = (text: string, size = 10, isBold = false, color = rgb(0.06, 0.09, 0.16)) => {
      nextPageIfNeeded(size + 8);
      page.drawText(text, {
        x: margin,
        y,
        size,
        font: isBold ? bold : font,
        color,
      });
      y -= size + 6;
    };

    const wrap = (text: string, size = 10, usedBold = false) => {
      const activeFont = usedBold ? bold : font;
      const words = text.split(/\s+/).filter(Boolean);
      let line = "";

      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (activeFont.widthOfTextAtSize(test, size) <= maxWidth) {
          line = test;
          continue;
        }

        if (line) {
          drawLine(line, size, usedBold);
        }
        line = word;
      }

      if (line) {
        drawLine(line, size, usedBold);
      }
      y -= 2;
    };

    drawLine("NDIS Budget Utilisation Report (Proposal Prototype)", 17, true, rgb(0.07, 0.39, 0.36));
    drawLine(`Report ID: ${report.id}`, 10);
    drawLine(`Participant: ${plan?.participantName ?? "Unknown"}`, 10);
    drawLine(`Generated: ${new Date(report.generatedAt).toLocaleString("en-AU")}`, 10);
    y -= 6;

    drawLine("Executive Summary", 12, true, rgb(0.12, 0.2, 0.44));
    wrap(report.ai.executiveSummary);

    drawLine("Totals", 12, true, rgb(0.12, 0.2, 0.44));
    drawLine(`Allocated: ${formatMoney(report.totals.allocatedTotal)}`);
    drawLine(`Spent: ${formatMoney(report.totals.spentTotal)}`);
    drawLine(`Remaining: ${formatMoney(report.totals.remainingTotal)}`);
    y -= 4;

    drawLine("Key Findings", 12, true, rgb(0.12, 0.2, 0.44));
    for (const finding of report.ai.keyFindings) {
      wrap(`- ${finding}`);
    }

    drawLine("Recommendations", 12, true, rgb(0.12, 0.2, 0.44));
    for (const recommendation of report.ai.recommendations) {
      wrap(`- ${recommendation}`);
    }

    drawLine("Recent Spend Entries", 12, true, rgb(0.12, 0.2, 0.44));
    if (entries.length === 0) {
      drawLine("No spend entries captured for this plan.");
    } else {
      for (const entry of entries) {
        wrap(`${entry.spentOn} | ${entry.category} | ${entry.description} | ${formatMoney(entry.amount)}`);
      }
    }

    const bytes = await pdfDoc.save();
    const payload = new Uint8Array(bytes.byteLength);
    payload.set(bytes);
    const blob = new Blob([payload], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `proposal-demo-${report.id}.pdf`;
    link.click();
    URL.revokeObjectURL(url);

    setNotice("PDF downloaded. This is the formatted report deliverable clients receive.");
    recordEvent("Report PDF Downloaded", "Formatted report PDF was exported successfully.");
    toast.success("Formatted PDF downloaded.");
  };

  const resetDemo = () => {
    setPlans([]);
    setSpendEntries([]);
    setReports([]);
    setSelectedPlanId("");
    setDashboardPage("intake");
    setSpendCategory("Core Supports");
    setSpendDescription("Support worker shift");
    setSpendAmount("250.00");
    setSpendOn("2026-02-26");
    setNotice("Scenario reset. No participant profiles exist. Step 1 intake is ready.");
    recordEvent("Scenario Reset", "All sample profiles and records were cleared.");
    toast.success("Default scenario restored.");
  };

  if (!isLoggedIn) {
    return (
      <>
        <Toaster
          richColors
          position="top-right"
          toastOptions={{ style: { borderRadius: "12px", border: "1px solid #cbd5e1" } }}
        />
        <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center px-6 py-14">
          <section className="grid w-full gap-6 lg:grid-cols-[1.2fr_0.9fr]">
            <article className="card-pop reveal rounded-3xl p-8 sm:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-teal-700">Client Proposal Prototype</p>
            <h1 className="mt-3 text-4xl tracking-tight text-slate-900 sm:text-5xl">NDIS SaaS MVP Flow in One Page</h1>
            <p className="mt-4 max-w-2xl text-sm leading-8 text-slate-600 sm:text-base">
              The prototype covers the full agreed scope: secure login, PDF plan upload, structured budget extraction,
              spend capture, OpenAI API analysis, admin visibility, and downloadable report PDF output.
            </p>
            <ul className="mt-7 grid gap-3 text-sm text-slate-700">
              <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                Shows secure login and user-scoped workflow from upload through reporting.
              </li>
              <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                Participant profiles are created live from uploaded sample PDFs.
              </li>
              <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                Demonstrates admin dashboard visibility and formatted downloadable PDF reports.
              </li>
              <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                Mirrors the preferred delivery stack: Next.js + Supabase + OpenAI API, with documentation handover.
              </li>
            </ul>
            </article>

            <article className="card-pop reveal reveal-delay rounded-3xl p-8">
              <h2 className="text-2xl text-slate-900">Preview Access</h2>
              <p className="mt-2 text-sm text-slate-600">Credentials are prefilled for immediate review.</p>
              <form onSubmit={handleLogin} className="mt-5 grid gap-3">
                <label className="grid gap-1 text-sm text-slate-700">
                  Email
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-teal-500"
                  />
                </label>
                <label className="grid gap-1 text-sm text-slate-700">
                  Password
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-teal-500"
                  />
                </label>
                <button className="mt-2 rounded-lg bg-gradient-to-r from-teal-700 to-cyan-700 px-4 py-2 text-sm font-semibold text-white shadow-md hover:from-teal-800 hover:to-cyan-800">
                  Open Prototype
                </button>
              </form>
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{notice}</p>
            </article>
          </section>
        </main>
      </>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-6 py-8">
      <Toaster
        richColors
        position="top-right"
        toastOptions={{ style: { borderRadius: "12px", border: "1px solid #cbd5e1" } }}
      />
      <header className="card-pop reveal rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-700">Single-Page Prototype Workspace</p>
            <h1 className="text-2xl tracking-tight text-slate-900">NDIS Plan Budget & Reporting MVP</h1>
            <p className="text-xs text-slate-500">
              Demonstrates the requested product flow using seed data in no-infrastructure mode.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-sm">
            <button
              onClick={() => setActiveView("dashboard")}
              className={`rounded-lg px-3 py-2 font-medium transition ${
                activeView === "dashboard"
                  ? "bg-gradient-to-r from-slate-900 to-slate-700 text-white shadow-md"
                  : "border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Workflow
            </button>
            <button
              onClick={() => setActiveView("admin")}
              className={`rounded-lg px-3 py-2 font-medium transition ${
                activeView === "admin"
                  ? "bg-gradient-to-r from-slate-900 to-slate-700 text-white shadow-md"
                  : "border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Admin
            </button>
            <button
              onClick={() => setActiveView("script")}
              className={`rounded-lg px-3 py-2 font-medium transition ${
                activeView === "script"
                  ? "bg-gradient-to-r from-slate-900 to-slate-700 text-white shadow-md"
                  : "border border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              Scope Summary
            </button>
            <button
              onClick={resetDemo}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              Restore Default Scenario
            </button>
          </div>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.2fr]">
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{notice}</p>
          <article className="pulse-event rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">Latest System Event</p>
            <p className="mt-0.5 text-sm font-semibold text-emerald-900">{recentEvent.title}</p>
            <p className="text-xs text-emerald-800">{recentEvent.detail}</p>
            <p className="mt-1 text-[11px] text-emerald-700">
              {new Date(recentEvent.timestamp).toLocaleTimeString("en-AU")}
            </p>
          </article>
        </div>
      </header>

      {activeView === "dashboard" ? (
        showIntakePage ? (
          <section className="mt-5">
            <article className="card-pop reveal mx-auto w-full max-w-5xl rounded-3xl p-6 sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Page 1 of 2</p>
              <h2 className="mt-2 text-2xl text-slate-900">Step 1. Create Participant from Plan PDF</h2>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-600">
                The intake page is shown only when no participant profile is selected. Uploading a PDF creates a
                participant profile and automatically opens the workspace page for Steps 2 to 5.
              </p>

              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-semibold text-slate-900">Secure PDF Plan Upload (Simulation)</h3>
                <p className="mt-1 text-xs text-slate-500">Simulates private storage, parsing, and structured budget extraction.</p>
                <label className="mt-3 flex flex-col gap-2 text-sm text-slate-700 sm:flex-row sm:items-center">
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleUpload}
                    disabled={isUploading}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-teal-700 file:px-3 file:py-1.5 file:font-semibold file:text-white hover:file:bg-teal-800 disabled:opacity-70"
                  />
                  <span className="text-xs text-slate-500">
                    {isUploading ? "Processing upload..." : "Attach any sample PDF"}
                  </span>
                </label>
                {isUploading ? (
                  <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50 p-3">
                    <p className="text-xs font-medium text-teal-800">
                      Processing pipeline: secure upload, text extraction, and structured budget output
                    </p>
                    <div className="progress-indeterminate mt-2 h-2 rounded-full bg-teal-200" />
                  </div>
                ) : null}
              </div>

              {hasCustomerProfiles ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
                  <p className="text-sm text-indigo-900">
                    {plans.length} participant profile(s) already created in this session.
                  </p>
                  <button
                    onClick={openWorkspacePage}
                    className="rounded-lg bg-gradient-to-r from-indigo-700 to-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-md hover:from-indigo-800 hover:to-blue-800"
                  >
                    Open Workspace Page (Steps 2-5)
                  </button>
                </div>
              ) : null}
            </article>
          </section>
        ) : (
          <section className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_0.9fr]">
            <article className="card-pop reveal rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">Page 2 of 2</p>
                  <h2 className="text-xl text-slate-900">Participant Workspace</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedPlan?.id ?? ""}
                    onChange={(event) => {
                      setSelectedPlanId(event.target.value);
                      setDashboardPage("workspace");
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.participantName} - {plan.fileName}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={openIntakePage}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Create Another Participant
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Participant</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{selectedPlan?.participantName ?? "-"}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">NDIS Number</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{selectedPlan?.ndisNumber ?? "-"}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Uploaded</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedPlan ? new Date(selectedPlan.uploadedAt).toLocaleDateString("en-AU") : "-"}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">2. Structured Budget Extraction</h3>
                <div className="mt-2 overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="text-xs uppercase tracking-wide text-slate-500">
                        <th className="pb-2">Category</th>
                        <th className="pb-2 text-right">Allocated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedPlan?.budgetLines ?? []).map((line) => (
                        <tr key={`${selectedPlan?.id}-${line.category}`} className="border-t border-slate-200 text-slate-700">
                          <td className="py-2">{line.category}</td>
                          <td className="py-2 text-right">{formatMoney(line.allocated)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">3. Spend Capture and Tracking</h3>
                <form onSubmit={handleAddSpend} className="mt-3 grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-sm text-slate-700">
                    Category
                    <input
                      value={spendCategory}
                      onChange={(event) => setSpendCategory(event.target.value)}
                      list="demo-categories"
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-slate-700">
                    Amount (AUD)
                    <input
                      value={spendAmount}
                      onChange={(event) => setSpendAmount(event.target.value)}
                      type="number"
                      step="0.01"
                      min="0"
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-slate-700">
                    Description
                    <input
                      value={spendDescription}
                      onChange={(event) => setSpendDescription(event.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <label className="grid gap-1 text-sm text-slate-700">
                    Spend Date
                    <input
                      value={spendOn}
                      onChange={(event) => setSpendOn(event.target.value)}
                      type="date"
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <button className="sm:col-span-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                    Save Spend Entry
                  </button>
                </form>
                <datalist id="demo-categories">
                  {(selectedPlan?.budgetLines ?? []).map((line) => (
                    <option key={line.category} value={line.category} />
                  ))}
                </datalist>

                <div className="mt-3 overflow-auto">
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
                      {selectedEntries.length === 0 ? (
                        <tr>
                          <td className="py-3 text-slate-500" colSpan={5}>
                            No spend entries for this plan.
                          </td>
                        </tr>
                      ) : (
                        selectedEntries
                          .slice()
                          .sort((a, b) => (a.spentOn < b.spentOn ? 1 : -1))
                          .map((entry) => (
                            <tr key={entry.id} className="border-t border-slate-200 text-slate-700">
                              <td className="py-2">{entry.spentOn}</td>
                              <td className="py-2">{entry.category}</td>
                              <td className="py-2">{entry.description}</td>
                              <td className="py-2 text-right">{formatMoney(entry.amount)}</td>
                              <td className="py-2 text-right">
                                <button
                                  onClick={() => handleDeleteSpend(entry.id)}
                                  className="rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Remove
                                </button>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </article>

            <aside className="reveal reveal-delay grid gap-4">
              <article className="card-pop rounded-3xl p-5">
                <h3 className="text-lg text-slate-900">4. OpenAI Report Generation</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Simulates the OpenAI API reporting step to show output structure and UX flow.
                </p>
                <button
                  onClick={handleGenerateReport}
                  disabled={isGenerating || !selectedPlan}
                  className="mt-3 w-full rounded-lg bg-gradient-to-r from-slate-900 to-slate-700 px-4 py-2 text-sm font-semibold text-white shadow-md hover:from-slate-800 hover:to-slate-600 disabled:opacity-60"
                >
                  {isGenerating ? "Generating..." : "Generate Report Draft"}
                </button>
                {isGenerating ? (
                  <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                    <p className="text-xs font-medium text-indigo-800">
                      Building AI summary, findings, risk flags, and recommendation sections...
                    </p>
                    <div className="progress-indeterminate mt-2 h-2 rounded-full bg-indigo-200" />
                  </div>
                ) : null}
              </article>

              <article className="card-pop rounded-3xl p-5">
                <h3 className="text-lg text-slate-900">Real-Time Budget Snapshot</h3>
                <div className="mt-3 grid gap-2 text-sm">
                  <p className="rounded-lg bg-slate-50 px-3 py-2">Allocated: {formatMoney(selectedTotals.allocatedTotal)}</p>
                  <p className="rounded-lg bg-slate-50 px-3 py-2">Spent: {formatMoney(selectedTotals.spentTotal)}</p>
                  <p className="rounded-lg bg-slate-50 px-3 py-2">Remaining: {formatMoney(selectedTotals.remainingTotal)}</p>
                </div>
              </article>

              <article className="card-pop rounded-3xl p-5">
                <h3 className="text-lg text-slate-900">5. Formatted Report Output</h3>
                {!latestReport ? (
                  <p className="mt-2 text-sm text-slate-600">Generate a report draft to preview findings and export.</p>
                ) : (
                  <div className="mt-3 grid gap-2 text-sm text-slate-700">
                    <p className="text-xs text-slate-500">Generated {new Date(latestReport.generatedAt).toLocaleString("en-AU")}</p>
                    <p className="rounded-lg bg-slate-50 px-3 py-2">{latestReport.ai.executiveSummary}</p>
                    <button
                      onClick={() => handleDownloadReport(latestReport)}
                      className="rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Download Formatted PDF
                    </button>
                  </div>
                )}
              </article>
            </aside>
          </section>
        )
      ) : null}

      {activeView === "admin" ? (
        <section className="mt-5 grid gap-4">
          <article className="card-pop reveal rounded-3xl p-5">
            <h2 className="text-xl text-slate-900">Admin Dashboard Snapshot (Prototype)</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Users</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">3</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Plans</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{globalMetrics.plans}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Spend Entries</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{globalMetrics.spendEntries}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Reports</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{globalMetrics.reports}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 text-sm text-slate-700 sm:grid-cols-3">
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2">Portfolio allocated: {formatMoney(globalMetrics.allocated)}</p>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2">Portfolio spent: {formatMoney(globalMetrics.spent)}</p>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2">Portfolio remaining: {formatMoney(globalMetrics.remaining)}</p>
            </div>
          </article>

          <article className="card-pop reveal reveal-delay rounded-3xl p-5">
            <h3 className="text-lg text-slate-900">Recent Report Runs</h3>
            <div className="mt-3 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-slate-500">
                    <th className="pb-2">Report ID</th>
                    <th className="pb-2">Plan</th>
                    <th className="pb-2">Generated</th>
                    <th className="pb-2 text-right">Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => {
                    const plan = plans.find((item) => item.id === report.planId);
                    return (
                      <tr key={report.id} className="border-t border-slate-200 text-slate-700">
                        <td className="py-2">{report.id}</td>
                        <td className="py-2">{plan?.participantName ?? "Unknown"}</td>
                        <td className="py-2">{new Date(report.generatedAt).toLocaleString("en-AU")}</td>
                        <td className="py-2 text-right">{formatMoney(report.totals.remainingTotal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      ) : null}

      {activeView === "script" ? (
        <section className="card-pop mt-5 reveal grid gap-4 rounded-3xl p-6">
          <h2 className="text-xl text-slate-900">Scope and Deliverables Overview</h2>
          <ol className="grid gap-3 text-sm text-slate-700">
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              1. This prototype demonstrates a lean MVP experience for NDIS providers, coordinators, and admin teams.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              2. Plan PDFs are uploaded and parsed into structured budget categories for immediate visibility.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              3. Spend entries are captured against categories with real-time remaining budget calculations.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              4. OpenAI API integration generates narrative insights, risks, and recommendations from structured data.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              5. Formatted PDF reports are produced as downloadable stakeholder-ready outputs.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              6. Admin dashboard provides usage visibility across plans, spend entries, and generated reports.
            </li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              7. Delivery includes deployed MVP, admin dashboard, secure PDF reporting, and documentation/handover.
            </li>
          </ol>
        </section>
      ) : null}
    </main>
  );
}
