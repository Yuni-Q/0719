import type { ReactNode } from "react";

export interface SurfaceProps {
  heading: string;
  children: ReactNode;
}

export function Surface({ heading, children }: SurfaceProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
        {heading}
      </h1>
      <div className="mt-6">{children}</div>
    </section>
  );
}
