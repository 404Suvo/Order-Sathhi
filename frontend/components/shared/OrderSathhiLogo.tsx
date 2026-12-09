"use client";

import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export function OrderSathhiLogo({
  variant = "brand",
  size = "md",
  inverted = false,
  showTagline = false,
  tagline = "Connect • Order • Grow",
  className,
}: {
  variant?: "brand" | "icon" | "lockup";
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
  showTagline?: boolean;
  tagline?: string;
  className?: string;
}) {
  const iconSizeCls =
    size === "sm"
      ? "h-8 w-8"
      : size === "lg"
        ? "h-10 w-10 sm:h-12 sm:w-12"
        : "h-9 w-9 sm:h-10 sm:w-10";

  const wordmarkCls =
    size === "sm"
      ? "text-[16px] sm:text-[17px]"
      : size === "lg"
        ? "text-[19px] sm:text-[23px]"
        : "text-[17px] sm:text-[19px]";

  const lockupCls =
    size === "sm"
      ? "h-10"
      : size === "lg"
        ? "h-14 sm:h-16"
        : "h-12 sm:h-13";

  if (variant === "icon") {
    return (
      <Image
        src="/ordersathhi-icon.png"
        alt="OrderSathhi"
        width={192}
        height={192}
        priority
        className={cn(
          "shrink-0 select-none object-contain transition-transform duration-200",
          iconSizeCls,
          className,
        )}
      />
    );
  }

  if (variant === "lockup") {
    return (
      <Image
        src="/ordersathhi-logo.png"
        alt="OrderSathhi — Connect • Order • Grow"
        width={831}
        height={192}
        priority
        className={cn("w-auto shrink-0 select-none object-contain", lockupCls, className)}
      />
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5 sm:gap-3", className)}>
      <Image
        src="/ordersathhi-icon.png"
        alt=""
        width={192}
        height={192}
        priority
        aria-hidden="true"
        className={cn(
          "shrink-0 select-none object-contain transition-transform duration-200 group-hover:scale-[1.03]",
          iconSizeCls,
        )}
      />
      <span className="min-w-0">
        <span
          className={cn(
            "font-display block truncate font-bold leading-none tracking-[-0.03em]",
            wordmarkCls,
          )}
        >
          <span
            className={cn(
              inverted
                ? "text-[#F5F2EC]"
                : "text-[#111111] dark:text-[#F5F2EC]",
            )}
          >
            Order
          </span>
          <span className="text-[#FF5A00] dark:text-[#FF6B00]">Sathhi</span>
        </span>
        {showTagline && (
          <span
            className={cn(
              "mt-1 block truncate font-code text-[9.5px] font-medium tracking-[0.07em]",
              inverted
                ? "text-[#B8B3A8]"
                : "text-[#6E6A62] dark:text-[#8A857B]",
            )}
          >
            {tagline}
          </span>
        )}
      </span>
    </span>
  );
}
