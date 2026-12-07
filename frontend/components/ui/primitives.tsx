"use client";

import React, { createContext, useCallback, useContext, useEffect, useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import type { SemanticTone } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function Card({
  className,
  interactive = false,
  children,
}: {
  className?: string;
  interactive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-[10px] border border-[#E9EAF0] bg-white [box-shadow:var(--shadow-card)] transition-[transform,box-shadow,border-color] duration-200 ease-out dark:border-[#272B3D] dark:bg-[#161925]",
        interactive &&
          "hover:-translate-y-0.5 hover:border-[#D7DAE5] hover:[box-shadow:var(--shadow-elevated)] dark:hover:border-[#353B52]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("border-b border-[#E9EAF0] px-5 py-4 dark:border-[#272B3D]", className)}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <h2 className={cn("font-display text-[15px] font-semibold tracking-[-0.015em] text-[#171923] dark:text-[#F1F2F7]", className)}>
      {children}
    </h2>
  );
}

export function CardDescription({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <p className={cn("mt-0.5 text-[13px] text-[#737789] dark:text-[#8B90A3]", className)}>
      {children}
    </p>
  );
}

export function CardContent({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

const BADGE_CLASSES: Record<SemanticTone, string> = {
  success:
    "border-[#16A36A]/20 bg-[#ECFDF5] text-[#0F7A50] dark:border-[#34D399]/25 dark:bg-[#112D22] dark:text-[#6EE7B7]",
  warning:
    "border-[#E5A33D]/25 bg-[#FEF8EC] text-[#9C6610] dark:border-[#FBBF24]/25 dark:bg-[#2A2112] dark:text-[#FCD34D]",
  danger:
    "border-[#E45B66]/20 bg-[#FEF1F2] text-[#B9323E] dark:border-[#F87171]/25 dark:bg-[#2F161B] dark:text-[#FCA5A5]",
  info:
    "border-[#3B82F6]/20 bg-[#EFF6FF] text-[#1D4ED8] dark:border-[#60A5FA]/25 dark:bg-[#142338] dark:text-[#93C5FD]",
  ai:
    "border-[#625BDB]/20 bg-[#F0EFFF] text-[#4F48C7] dark:border-[#837AF4]/30 dark:bg-[#232145] dark:text-[#B4B0FB]",
  neutral:
    "border-[#E9EAF0] bg-[#F5F6FA] text-[#52576A] dark:border-[#272B3D] dark:bg-[#1E2232] dark:text-[#B6BAC9]",
};

const BADGE_DOT_CLASSES: Record<SemanticTone, string> = {
  success: "bg-[#16A36A] dark:bg-[#34D399]",
  warning: "bg-[#E5A33D] dark:bg-[#FBBF24]",
  danger: "bg-[#E45B66] dark:bg-[#F87171]",
  info: "bg-[#3B82F6] dark:bg-[#60A5FA]",
  ai: "bg-[#625BDB] dark:bg-[#837AF4]",
  neutral: "bg-[#737789] dark:bg-[#8B90A3]",
};

export function Badge({
  variant = "neutral",
  dot = false,
  className,
  children,
}: {
  variant?: SemanticTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-[18px]",
        BADGE_CLASSES[variant],
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", BADGE_DOT_CLASSES[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}

type ButtonVariant = "primary" | "emerald" | "secondary" | "outline" | "danger" | "ghost";

const BTN_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#625BDB] text-white hover:bg-[#524BC9] shadow-2xs dark:bg-[#6D66E8] dark:hover:bg-[#7E77F2]",
  emerald:
    "bg-[#16A36A] text-white hover:bg-[#128757] shadow-2xs dark:bg-[#16A36A] dark:hover:bg-[#1BB577]",
  secondary:
    "border border-[#625BDB]/20 bg-[#F0EFFF] text-[#4F48C7] hover:bg-[#E5E3FE] font-medium dark:border-[#837AF4]/30 dark:bg-[#232145] dark:text-[#C5C1FF] dark:hover:bg-[#2C2A57]",
  outline:
    "border border-[#E9EAF0] bg-white text-[#171923] hover:border-[#D7DAE5] hover:bg-[#F5F6FA] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7] dark:hover:border-[#353B52] dark:hover:bg-[#1E2232]",
  danger:
    "bg-[#E45B66] text-white hover:bg-[#CE4551] shadow-2xs",
  ghost:
    "text-[#52576A] hover:bg-[#F5F6FA] hover:text-[#171923] dark:text-[#8B90A3] dark:hover:bg-[#1E2232] dark:hover:text-[#F1F2F7]",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  className?: string;
} = {}) {
  const sizeCls =
    size === "sm"
      ? "min-h-[36px] px-3 py-1.5 text-[13px]"
      : size === "lg"
        ? "min-h-[44px] px-5 py-2.5 text-sm"
        : "min-h-[38px] px-4 py-2 text-[13.5px]";

  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#625BDB] disabled:cursor-not-allowed disabled:opacity-50",
    sizeCls,
    BTN_CLASSES[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <button
      {...props}
      className={buttonClasses({ variant, size, className })}
    >
      {children}
    </button>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "min-h-[38px] w-full rounded-lg border border-[#E9EAF0] bg-white px-3.5 py-2 text-[13.5px] text-[#171923] placeholder:text-[#737789] transition-colors focus:border-[#625BDB] focus:ring-2 focus:ring-[#625BDB]/15 focus:outline-none dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7] dark:placeholder:text-[#8B90A3] dark:focus:border-[#837AF4]",
        className,
      )}
    />
  );
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "min-h-[38px] rounded-lg border border-[#E9EAF0] bg-white px-3 py-2 text-[13.5px] text-[#171923] transition-colors focus:border-[#625BDB] focus:ring-2 focus:ring-[#625BDB]/15 focus:outline-none dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7] dark:focus:border-[#837AF4]",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full rounded-lg border border-[#E9EAF0] bg-white px-3.5 py-2.5 text-[13.5px] text-[#171923] placeholder:text-[#737789] transition-colors focus:border-[#625BDB] focus:ring-2 focus:ring-[#625BDB]/15 focus:outline-none dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7] dark:placeholder:text-[#8B90A3] dark:focus:border-[#837AF4]",
        className,
      )}
    />
  );
}

export function TooltipInfo({
  text,
  label = "More information",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <span className={cn("relative inline-flex items-center", className)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:text-[#8B90A3] dark:hover:bg-[#1E2232] dark:hover:text-[#F1F2F7]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-64 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border border-[#272B3D] bg-[#171923] px-3 py-2 text-[12px] font-normal leading-relaxed text-[#F7F8FC] shadow-lg dark:bg-[#0F111A]"
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("surface-card space-y-3 p-5", className)}>
      <div className="skeleton-shimmer h-3.5 w-1/3 rounded-md" />
      <div className="skeleton-shimmer h-8 w-1/2 rounded-lg" />
      <div className="skeleton-shimmer h-3.5 w-2/3 rounded-md" />
    </div>
  );
}

export function SkeletonRow({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 border-b border-[#E9EAF0] py-3.5 last:border-b-0 dark:border-[#272B3D]", className)}>
      <div className="flex-1 space-y-2">
        <div className="skeleton-shimmer h-4 w-44 rounded-md" />
        <div className="skeleton-shimmer h-3.5 w-64 rounded-md" />
      </div>
      <div className="skeleton-shimmer h-6 w-24 rounded-full" />
    </div>
  );
}

export function SlideOverDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#171923]/35 backdrop-blur-[2px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduced ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduced ? undefined : { x: "100%" }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#E9EAF0] bg-white shadow-2xl dark:border-[#272B3D] dark:bg-[#161925]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E9EAF0] px-6 py-4 dark:border-[#272B3D]">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#171923] dark:text-[#F1F2F7]">{title}</h2>
                {subtitle && (
                  <p className="mt-0.5 text-[13px] text-[#737789] dark:text-[#8B90A3]">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:text-[#8B90A3] dark:hover:bg-[#1E2232]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  loading = false,
  onCancel,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => !loading && onCancel()}
            className="fixed inset-0 bg-[#171923]/40 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduced ? false : { opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="relative z-10 w-full max-w-md rounded-xl border border-[#E9EAF0] bg-white p-6 [box-shadow:var(--shadow-elevated)] dark:border-[#272B3D] dark:bg-[#161925]"
          >
            <h3 className="font-display text-lg font-semibold text-[#171923] dark:text-[#F1F2F7]">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52576A] dark:text-[#B6BAC9]">{description}</p>
            {children && <div className="mt-4">{children}</div>}
            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
                Cancel
              </Button>
              <Button variant={confirmVariant} size="sm" onClick={onConfirm} disabled={loading}>
                {loading ? "Processing..." : confirmLabel}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface ToastItem {
  id: number;
  title: string;
  tone: "success" | "warning" | "danger" | "info";
}

const ToastContext = createContext<{
  pushToast: (title: string, tone?: ToastItem["tone"]) => void;
}>({
  pushToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const reduced = useReducedMotion();

  const pushToast = useCallback((title: string, tone: ToastItem["tone"] = "success") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, title, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-full max-w-sm flex-col gap-2 lg:bottom-5"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={reduced ? false : { opacity: 0, x: 20, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={reduced ? undefined : { opacity: 0, x: 20 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl border border-[#E9EAF0] bg-white px-4 py-3 text-sm font-medium text-[#171923] [box-shadow:var(--shadow-elevated)] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]"
            >
              <div className="flex items-center gap-2.5">
                {toast.tone === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A36A]" />
                ) : toast.tone === "danger" ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#E45B66]" />
                ) : toast.tone === "warning" ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5A33D]" />
                ) : (
                  <Info className="h-4 w-4 shrink-0 text-[#625BDB]" />
                )}
                <span>{toast.title}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="rounded-md p-1 text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] dark:hover:bg-[#1E2232]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
