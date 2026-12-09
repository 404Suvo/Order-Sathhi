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
        "rounded-[6px] border border-[#DDD6C9] bg-white [box-shadow:var(--shadow-card)] transition-[transform,box-shadow,border-color] duration-200 ease-out dark:border-[#2A2A26] dark:bg-[#141413]",
        interactive &&
          "hover:-translate-y-0.5 hover:border-[#111111] hover:[box-shadow:var(--shadow-elevated)] dark:hover:border-[#F5F2EC]/45",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("border-b border-[#DDD6C9] px-5 py-4 dark:border-[#2A2A26]", className)}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <h2
      className={cn(
        "font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]",
        className,
      )}
    >
      {children}
    </h2>
  );
}

export function CardDescription({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <p className={cn("mt-0.5 text-[13px] text-[#6E6A62] dark:text-[#8A857B]", className)}>
      {children}
    </p>
  );
}

export function CardContent({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

const BADGE_CLASSES: Record<SemanticTone, string> = {
  success:
    "border-[#127A48]/25 bg-[#E7F6EE] text-[#0E643B] dark:border-[#34D399]/30 dark:bg-[#0F291E] dark:text-[#6EE7B7]",
  warning:
    "border-[#A65B00]/25 bg-[#FEF3DC] text-[#8F4D00] dark:border-[#FBBF24]/30 dark:bg-[#281F0D] dark:text-[#FCD34D]",
  danger:
    "border-[#C92A2A]/25 bg-[#FDECEC] text-[#A82020] dark:border-[#F87171]/30 dark:bg-[#2B1314] dark:text-[#FCA5A5]",
  info:
    "border-[#1E4ED8]/25 bg-[#ECF2FF] text-[#1D4ED8] dark:border-[#60A5FA]/30 dark:bg-[#131E33] dark:text-[#93C5FD]",
  ai:
    "border-[#FF4D00]/30 bg-[#FFF0E8] text-[#C93800] dark:border-[#FF5A1F]/35 dark:bg-[#2A180F] dark:text-[#FF8A5C]",
  neutral:
    "border-[#DDD6C9] bg-[#FAF8F4] text-[#45423C] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#B8B3A8]",
};

const BADGE_DOT_CLASSES: Record<SemanticTone, string> = {
  success: "bg-[#127A48] dark:bg-[#34D399]",
  warning: "bg-[#A65B00] dark:bg-[#FBBF24]",
  danger: "bg-[#C92A2A] dark:bg-[#F87171]",
  info: "bg-[#1E4ED8] dark:bg-[#60A5FA]",
  ai: "bg-[#FF4D00] dark:bg-[#FF5A1F]",
  neutral: "bg-[#6E6A62] dark:bg-[#8A857B]",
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
        "inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[11.5px] font-medium leading-[18px] tracking-[-0.005em]",
        BADGE_CLASSES[variant],
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", BADGE_DOT_CLASSES[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}

type ButtonVariant = "primary" | "accent" | "emerald" | "secondary" | "outline" | "danger" | "ghost";

const BTN_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border border-[#111111] bg-[#111111] text-[#F5F2EC] hover:bg-[#FF4D00] hover:border-[#FF4D00] hover:text-[#111111] dark:border-[#F5F2EC] dark:bg-[#F5F2EC] dark:text-[#111111] dark:hover:bg-[#FF5A1F] dark:hover:border-[#FF5A1F] dark:hover:text-[#111111]",
  accent:
    "border border-[#FF4D00] bg-[#FF4D00] text-[#111111] font-semibold hover:bg-[#E04300] hover:border-[#E04300] dark:bg-[#FF5A1F] dark:border-[#FF5A1F] dark:text-[#111111]",
  emerald:
    "border border-[#127A48] bg-[#127A48] text-white hover:bg-[#0E643B] dark:border-[#16A36A] dark:bg-[#16A36A] dark:hover:bg-[#1BB577]",
  secondary:
    "border border-[#FF4D00]/30 bg-[#FFF0E8] text-[#C93800] hover:bg-[#FFE3D4] font-medium dark:border-[#FF5A1F]/35 dark:bg-[#2A180F] dark:text-[#FF8A5C] dark:hover:bg-[#3A2013]",
  outline:
    "border border-[#DDD6C9] bg-white text-[#111111] hover:border-[#111111] hover:bg-[#FAF8F4] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC] dark:hover:border-[#F5F2EC]/50 dark:hover:bg-[#1E1E1B]",
  danger:
    "border border-[#C92A2A] bg-[#C92A2A] text-white hover:bg-[#AD2020]",
  ghost:
    "text-[#45423C] hover:bg-[#EAE4D9]/70 hover:text-[#111111] dark:text-[#8A857B] dark:hover:bg-[#1E1E1B] dark:hover:text-[#F5F2EC]",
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
      ? "min-h-[36px] px-3.5 py-1.5 text-[12.5px]"
      : size === "lg"
        ? "min-h-[46px] px-6 py-2.5 text-sm"
        : "min-h-[38px] px-4 py-2 text-[13px]";

  return cn(
    "inline-flex items-center justify-center gap-2 rounded-[5px] font-medium tracking-[-0.01em] transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF4D00] disabled:cursor-not-allowed disabled:opacity-50",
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
        "min-h-[38px] w-full rounded-[5px] border border-[#DDD6C9] bg-white px-3.5 py-2 text-[13.5px] text-[#111111] placeholder:text-[#6E6A62] transition-colors focus:border-[#111111] focus:ring-2 focus:ring-[#FF4D00]/20 focus:outline-none dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC] dark:placeholder:text-[#8A857B] dark:focus:border-[#FF5A1F]",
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
        "min-h-[38px] rounded-[5px] border border-[#DDD6C9] bg-white px-3 py-2 text-[13.5px] text-[#111111] transition-colors focus:border-[#111111] focus:ring-2 focus:ring-[#FF4D00]/20 focus:outline-none dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC] dark:focus:border-[#FF5A1F]",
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
        "w-full rounded-[5px] border border-[#DDD6C9] bg-white px-3.5 py-2.5 text-[13.5px] text-[#111111] placeholder:text-[#6E6A62] transition-colors focus:border-[#111111] focus:ring-2 focus:ring-[#FF4D00]/20 focus:outline-none dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC] dark:placeholder:text-[#8A857B] dark:focus:border-[#FF5A1F]",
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
        className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[#6E6A62] transition-colors hover:bg-[#EAE4D9]/70 hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:text-[#8A857B] dark:hover:bg-[#1E1E1B] dark:hover:text-[#F5F2EC]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-64 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[5px] border border-[#2A2A26] bg-[#111111] px-3 py-2 text-[12px] font-normal leading-relaxed text-[#F5F2EC] shadow-lg"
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
      <div className="skeleton-shimmer h-3.5 w-1/3 rounded-[3px]" />
      <div className="skeleton-shimmer h-8 w-1/2 rounded-[4px]" />
      <div className="skeleton-shimmer h-3.5 w-2/3 rounded-[3px]" />
    </div>
  );
}

export function SkeletonRow({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 border-b border-[#DDD6C9] py-3.5 last:border-b-0 dark:border-[#2A2A26]",
        className,
      )}
    >
      <div className="flex-1 space-y-2">
        <div className="skeleton-shimmer h-4 w-44 rounded-[3px]" />
        <div className="skeleton-shimmer h-3.5 w-64 rounded-[3px]" />
      </div>
      <div className="skeleton-shimmer h-6 w-24 rounded-[4px]" />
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
            className="fixed inset-0 bg-[#111111]/45 backdrop-blur-[2px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduced ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduced ? undefined : { x: "100%" }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#111111] bg-[#FAF8F4] shadow-2xl dark:border-[#2A2A26] dark:bg-[#141413]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#DDD6C9] bg-white px-6 py-4 dark:border-[#2A2A26] dark:bg-[#111110]">
              <div>
                <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 text-[13px] text-[#6E6A62] dark:text-[#8A857B]">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#DDD6C9] text-[#6E6A62] transition-colors hover:border-[#111111] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:border-[#2A2A26] dark:text-[#8A857B] dark:hover:text-[#F5F2EC]"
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
            className="fixed inset-0 bg-[#111111]/50 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduced ? false : { opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-md rounded-[6px] border border-[#111111] bg-white p-6 [box-shadow:var(--shadow-elevated)] dark:border-[#3F3E39] dark:bg-[#141413]"
          >
            <h3 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
              {title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
              {description}
            </p>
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
              className="pointer-events-auto flex items-center justify-between gap-3 rounded-[6px] border border-[#111111] bg-[#111111] px-4 py-3 text-sm font-medium text-[#F5F2EC] [box-shadow:var(--shadow-elevated)] dark:border-[#3F3E39]"
            >
              <div className="flex items-center gap-2.5">
                {toast.tone === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C9F230]" />
                ) : toast.tone === "danger" ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#F87171]" />
                ) : toast.tone === "warning" ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" />
                ) : (
                  <Info className="h-4 w-4 shrink-0 text-[#FF5A1F]" />
                )}
                <span>{toast.title}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="rounded-[4px] p-1 text-[#8A857B] transition-colors hover:bg-white/10 hover:text-white"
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
