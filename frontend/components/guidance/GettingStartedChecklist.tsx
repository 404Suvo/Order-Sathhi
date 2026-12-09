"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Circle } from "lucide-react";
import { Badge, Card, CardContent } from "@/components/ui/primitives";
import { useUiI18n } from "@/lib/i18n";
import { useBooleanFlag } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { DashboardStats } from "@/types";

export function GettingStartedChecklist({ stats }: { stats: DashboardStats | null }) {
  const { t } = useUiI18n();
  const [visitedOrders] = useBooleanFlag("ordersaathi_step_viewed_order", false);
  const [editedNickname] = useBooleanFlag("ordersaathi_step_added_nickname", false);

  const steps = [
    {
      id: "sample",
      title: "Send a sample message",
      subtitle: "Test a Bengali, Hindi, or English order in the simulator",
      href: "/simulator",
      done: Boolean((stats?.recent_messages.length ?? 0) > 0 || (stats?.total_orders ?? 0) > 0),
    },
    {
      id: "view-order",
      title: "See the order created",
      subtitle: "Inspect matched SKUs, pricing, and rule checks",
      href: "/orders",
      done: Boolean(visitedOrders && (stats?.total_orders ?? 0) > 0),
    },
    {
      id: "approve",
      title: "Approve an order",
      subtitle: "Verify quantities and reserve stock in Approval Centre",
      href: "/approvals",
      done: Boolean((stats?.confirmed_orders ?? 0) > 0),
    },
    {
      id: "nickname",
      title: "Add a product nickname",
      subtitle: "Teach OrderSathhi local words like '12 wala box'",
      href: "/catalogue",
      done: Boolean(editedNickname),
    },
  ];

  const completed = steps.filter((s) => s.done).length;
  const pct = Math.round((completed / steps.length) * 100);

  return (
    <Card className="h-full overflow-hidden">
      <CardContent className="flex h-full min-w-0 flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
                {t("gettingStarted")}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#6E6A62] dark:text-[#8A857B]">
                {completed === steps.length
                  ? "Onboarding complete — ready for daily wholesale orders."
                  : `${completed} of ${steps.length} milestones completed`}
              </p>
            </div>
            <Badge variant={completed === steps.length ? "success" : "ai"} className="font-code tabular-nums">
              {completed}/{steps.length}
            </Badge>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EAE4D9] dark:bg-[#2A2A26]">
            <div
              className={cn(
                "h-full rounded-[2px] transition-all duration-300 ease-out",
                completed === steps.length ? "bg-[#127A48]" : "bg-[#FF4D00]",
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="space-y-2">
          {steps.map((step) => (
            <Link
              key={step.id}
              href={step.href}
              className={cn(
                "group flex min-w-0 items-center justify-between gap-3 rounded-[5px] border px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#FF4D00]",
                step.done
                  ? "border-[#DDD6C9] bg-[#FAF8F4] dark:border-[#2A2A26] dark:bg-[#111110]"
                  : "border-[#DDD6C9] bg-white hover:border-[#111111] hover:bg-[#FAF8F4] dark:border-[#2A2A26] dark:bg-[#141413] dark:hover:border-[#F5F2EC]/40",
              )}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {step.done ? (
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[#E7F6EE] text-[#127A48] dark:bg-[#0F291E] dark:text-[#6EE7B7]">
                    <Check className="h-3 w-3" />
                  </span>
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-[#C6BDB0] dark:text-[#403F39]" />
                )}
                <div className="min-w-0">
                  <p
                    className={cn(
                      "truncate text-[13.5px] font-medium",
                      step.done
                        ? "text-[#6E6A62] line-through dark:text-[#8A857B]"
                        : "text-[#111111] dark:text-[#F5F2EC]",
                    )}
                  >
                    {step.title}
                  </p>
                  <p className="truncate text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                    {step.subtitle}
                  </p>
                </div>
              </div>
              <ArrowRight
                className={cn(
                  "h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5",
                  step.done ? "text-[#C6BDB0]" : "text-[#6E6A62]",
                )}
              />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
