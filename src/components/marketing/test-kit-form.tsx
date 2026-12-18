"use client";

import { useState } from "react";

const inputClass = "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm";
const EXAMPLES = [
  "best [tool type] for [job]",
  "alternatives to [competitor]",
  "is [competitor] worth it",
  "how do I [task your product solves]",
  "what is the cheapest [tool type] for a small team",
];
const WEEKS = 4;

/** Builds the four-week log as a CSV: one row per question, per week, with three runs. Nothing leaves the browser. */
function buildCsv(brand: string, questions: string[]) {
  const header = ["Week", "Question", "Run 1 brand named", "Run 2 brand named", "Run 3 brand named", "Competitors named (in order)", "Source or link", "Notes"];
  const rows: string[][] = [];
  for (let w = 1; w <= WEEKS; w++) {
    for (const q of questions) {
      rows.push([String(w), q, "", "", "", "", "", brand ? `Brand: ${brand}` : ""]);
    }
  }
  return [header, ...rows].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

/** Five questions, a brand name, and a downloadable four-week log. */
export function TestKitForm() {
  const [brand, setBrand] = useState("");
  const [questions, setQuestions] = useState<string[]>(EXAMPLES.map((e) => e));

  const download = () => {
    const filled = questions.map((q) => q.trim()).filter(Boolean);
    if (filled.length === 0) return;
    const csv = "﻿" + buildCsv(brand.trim(), filled);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "ai-visibility-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <label className="block text-sm font-medium">
        Your brand name
        <input className={inputClass} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Your brand" />
      </label>

      <div className="space-y-3">
        <p className="text-sm font-medium">Five buyer questions (edit them, or use the examples as a pattern)</p>
        {questions.map((q, i) => (
          <label key={i} className="block text-sm">
            <span className="text-gray-500">Question {i + 1}</span>
            <input
              className={inputClass}
              value={q}
              onChange={(e) => setQuestions((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}
            />
          </label>
        ))}
      </div>

      <div className="rounded-md border p-4 text-sm text-gray-800">
        <p className="font-semibold">How to run it</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Ask each question in ChatGPT three times. Use a new chat each time and the same account.</li>
          <li>Record whether your brand appears in each run, and which competitors appear, in order.</li>
          <li>Ask the same five questions in Google. Note whether an AI answer appears and what it names.</li>
          <li>Repeat once a week for {WEEKS} weeks. Read the trend, not one run.</li>
        </ol>
      </div>

      <button
        type="button"
        onClick={download}
        className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        Download the {WEEKS}-week log (CSV)
      </button>
      <p className="text-xs text-gray-500">The log is built in your browser. Nothing is sent to us.</p>
    </div>
  );
}
