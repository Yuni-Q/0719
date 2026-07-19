"use client";

import { createApiClients } from "@project0719/api-client";
import { StatusBadge } from "@project0719/ui";
import { useQuery } from "@tanstack/react-query";

const browserApiClients = createApiClients();
const readinessPath = "/api/v1/health/ready" as const;

export type ApiStatusQueryClient = Pick<
  (typeof browserApiClients)["apiQueryClient"],
  "queryOptions"
>;

export interface ApiStatusProps {
  client?: ApiStatusQueryClient;
}

export function ApiStatus({
  client = browserApiClients.apiQueryClient,
}: ApiStatusProps) {
  const query = useQuery({
    ...client.queryOptions("get", readinessPath),
    staleTime: 30_000,
    retry: 1,
    retryDelay: 500,
  });

  if (query.isFetching) return <StatusBadge variant="loading" />;
  if (query.isError) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge variant="unavailable" />
        <button
          className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          onClick={() => void query.refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }
  return <StatusBadge variant="healthy" />;
}
