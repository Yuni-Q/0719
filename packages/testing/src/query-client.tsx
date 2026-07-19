import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

export interface TestQueryClientProviderProps {
  children: ReactNode;
  client?: QueryClient;
}

export function TestQueryClientProvider({
  children,
  client,
}: TestQueryClientProviderProps) {
  const [fallbackClient] = useState(createTestQueryClient);

  return (
    <QueryClientProvider client={client ?? fallbackClient}>
      {children}
    </QueryClientProvider>
  );
}
