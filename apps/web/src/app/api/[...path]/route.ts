import { proxyRequest } from "./proxy";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function handle(request: Request, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  return proxyRequest(request, path, {
    fetchImpl: globalThis.fetch,
    getApiInternalUrl: () => process.env.API_INTERNAL_URL ?? "",
  });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
