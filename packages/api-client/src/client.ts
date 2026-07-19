import createFetchClient from "openapi-fetch";
import createQueryClient from "openapi-react-query";

import { ApiError } from "./api-error.js";
import type { paths } from "./generated/schema.js";

async function parseErrorBody(response: Response): Promise<unknown> {
  const text = await response.clone().text();
  if (text.length === 0) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export function createApiClients(
  baseUrl = "",
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
) {
  const fetchClient = createFetchClient<paths>({
    baseUrl,
    fetch: fetchImpl,
  });

  fetchClient.use({
    onError() {
      return new ApiError({
        status: null,
        code: "NETWORK_ERROR",
        message: "Network request failed",
        body: null,
      });
    },
    async onResponse({ response }) {
      if (response.ok) return;
      throw new ApiError({
        status: response.status,
        code: "UPSTREAM_ERROR",
        message: "Request failed",
        body: await parseErrorBody(response),
      });
    },
  });

  return {
    fetchClient,
    apiQueryClient: createQueryClient(fetchClient),
  };
}
