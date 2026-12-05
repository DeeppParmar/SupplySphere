"use client";

import { useState } from "react";
import { HelpCircle } from "lucide-react";

export function SectionHelp({
  title,
  what,
  why,
}: {
  title: string;
  what: string;
  why: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`About ${title}`}
        aria-expanded={open}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#737373] transition-colors hover:bg-neutral-100 hover:text-[#171717]"
      >
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute left-0 top-7 z-30 w-72 rounded-xl border border-neutral-900/10 bg-white p-3.5 text-left shadow-md"
        >
          <div className="text-xs font-medium text-[#171717]">{title}</div>
          <p className="mt-1 text-xs leading-relaxed text-[#525252]">
            <span className="font-medium text-[#171717]">What it does:</span> {what}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#525252]">
            <span className="font-medium text-[#171717]">Why it matters:</span> {why}
          </p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 text-[11px] font-medium text-[#0f766e] hover:underline"
          >
            Got it
          </button>
        </div>
      )}
    </div>
  );
}
