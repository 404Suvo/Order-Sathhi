"use client";

import React from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/primitives";

export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[6px] border border-dashed border-[#C6bdb0] bg-[#FAF8F4] px-6 py-10 text-center dark:border-[#2A2A26] dark:bg-[#111110]">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[5px] border border-[#111111] bg-[#111111] text-[#C9F230] dark:border-[#3F3E39]">
        <Inbox className="h-5 w-5" />
      </div>

      <h3 className="font-display text-[15.5px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#6E6A62] dark:text-[#8A857B]">
        {description}
      </p>

      {actionLabel && actionHref && (
        <div className="mt-4">
          <Link href={actionHref} className={buttonClasses({ variant: "primary", size: "sm" })}>
            {actionLabel}
          </Link>
        </div>
      )}
      {actionLabel && !actionHref && onAction && (
        <div className="mt-4">
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
