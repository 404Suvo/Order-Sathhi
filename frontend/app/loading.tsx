import { OrderSathhiLogo } from "@/components/shared/OrderSathhiLogo";

export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading OrderSathhi"
      className="flex min-h-screen flex-col items-center justify-center bg-[#111111] px-6 text-[#F5F2EC]"
    >
      <div className="flex flex-col items-center gap-6">
        <OrderSathhiLogo variant="lockup" size="lg" />
        <div className="h-[2px] w-48 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#FF5A00]" />
        </div>
        <p className="font-code text-[11px] uppercase tracking-[0.18em] text-[#8A857B]">
          LOADING CONNECTED WORKSPACE
        </p>
      </div>
    </div>
  );
}
