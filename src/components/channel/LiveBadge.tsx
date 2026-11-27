import { cn } from "@/lib/utils";

export function LiveBadge({ className, size = "sm" }: { className?: string; size?: "sm" | "md" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-[#ff3b5c] font-bold uppercase tracking-wider text-white shadow-[0_0_12px_rgba(255,59,92,0.45)] ring-1 ring-white/20",
        size === "sm" ? "px-2 py-0.5 text-[9px]" : "px-3 py-1 text-[11px]",
        className
      )}
    >
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-live-pulse rounded-full bg-white/80" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
      </span>
      Live
    </span>
  );
}
