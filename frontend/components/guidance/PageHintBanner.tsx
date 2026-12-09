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
          className="inline-flex h-8 items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium text-[#6E6A62] transition-colors hover:bg-[#EAE4D9]/70 hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:text-[#8A857B] dark:hover:bg-[#1E1E1B]"
        >
          <Info className="h-3.5 w-3.5 text-[#FF4D00]" />
          Page guide
        </button>
      </div>
    );
  }

  return (
    <div className="mb-5 flex items-center justify-between gap-3 rounded-[6px] border border-[#DDD6C9] bg-white px-4 py-2.5 text-[13px] text-[#111111] [box-shadow:var(--shadow-card)] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]">
      <div className="flex items-start gap-2.5 sm:items-center">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] bg-[#FFF0E8] text-[#C93800] sm:mt-0 dark:bg-[#2A180F] dark:text-[#FF8A5C]">
          <Info className="h-3.5 w-3.5" />
        </span>
        <p className="leading-snug text-[#45423C] dark:text-[#B8B3A8]">
          <span className="font-semibold text-[#111111] dark:text-[#F5F2EC]">Guide:</span> {hint}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss page guide"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-[#6E6A62] transition-colors hover:bg-[#FAF8F4] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:text-[#8A857B] dark:hover:bg-[#1E1E1B]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
