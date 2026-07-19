const variants = {
  loading: {
    className: "bg-amber-100 text-amber-900",
    text: "Checking API",
  },
  healthy: {
    className: "bg-emerald-100 text-emerald-900",
    text: "API healthy",
  },
  unavailable: {
    className: "bg-rose-100 text-rose-900",
    text: "API unavailable",
  },
} as const;

export type StatusBadgeVariant = keyof typeof variants;

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
}

export function StatusBadge({ variant }: StatusBadgeProps) {
  const state = variants[variant];
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${state.className}`}
      role="status"
    >
      {state.text}
    </span>
  );
}
