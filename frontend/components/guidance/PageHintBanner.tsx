"use client";

import React from "react";
import { Info, X } from "lucide-react";
import { useBooleanFlag } from "@/lib/storage";

export function PageHintBanner({
  pageKey,
  hint,
}: {
  pageKey: string;
  hint: string;
}) {
  const [dismissed, setDismissed] = useBooleanFlag(`ordersaathi_hint_${pageKey}`, false);

  if (dismissed) {
    return (
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={() => setDismissed(false)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:text-[#8B90A3] dark:hover:bg-[#1E2232]"
        >
          <Info className="h-3.5 w-3.5 text-[#625BDB]" />
          Page guide
        </button>
      </div>
    );
  }

  return (
    <div className="mb-5 flex items-center justify-between gap-3 rounded-[10px] border border-[#E9EAF0] bg-white px-4 py-2.5 text-[13px] text-[#171923] [box-shadow:var(--shadow-card)] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]">
      <div className="flex items-start gap-2.5 sm:items-center">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F0EFFF] text-[#625BDB] sm:mt-0 dark:bg-[#232145] dark:text-[#A29BFA]">
          <Info className="h-3.5 w-3.5" />
        </span>
        <p className="leading-snug text-[#52576A] dark:text-[#B6BAC9]">
          <span className="font-semibold text-[#171923] dark:text-[#F1F2F7]">Guide:</span> {hint}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss page guide"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:text-[#8B90A3] dark:hover:bg-[#1E2232]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
