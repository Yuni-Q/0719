import { Surface } from "@project0719/ui";

import { ApiStatus } from "../features/api-status/api-status";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl items-center px-6 py-16">
      <div className="w-full">
        <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          project0719
        </p>
        <Surface heading="Service status">
          <p className="mb-4 text-sm leading-6 text-slate-600">
            The browser checks the internal API through the same-origin proxy.
          </p>
          <ApiStatus />
        </Surface>
      </div>
    </main>
  );
}
