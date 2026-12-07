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
    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#D7DAE5] bg-[#F7F8FC] px-6 py-10 text-center dark:border-[#272B3D] dark:bg-[#131622]">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#625BDB]/15 bg-[#F0EFFF] text-[#625BDB] dark:border-[#837AF4]/25 dark:bg-[#232145] dark:text-[#A29BFA]">
        <Inbox className="h-5 w-5" />
      </div>

      <h3 className="font-display text-[15px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#737789] dark:text-[#8B90A3]">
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
