export interface ProxyDependencies {
  fetchImpl: typeof globalThis.fetch;
  getApiInternalUrl: () => string;
}

const unavailableBody = JSON.stringify({
  statusCode: 502,
  code: "UPSTREAM_UNAVAILABLE",
  message: "API unavailable",
});

function unavailableResponse(): Response {
  return new Response(unavailableBody, {
    status: 502,
    headers: { "content-type": "application/json" },
  });
}

function allowedRequestHeaders(request: Request): Headers {
  const headers = new Headers();
  for (const name of ["accept", "content-type"] as const) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return headers;
}

function allowedResponseHeaders(response: Response): Headers {
  const headers = new Headers();
  for (const name of ["content-type", "cache-control"] as const) {
    const value = response.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return headers;
}

export async function proxyRequest(
  request: Request,
  path: string[],
  dependencies: ProxyDependencies,
): Promise<Response> {
  try {
    const browserUrl = new URL(request.url);
    const upstreamUrl = new URL(dependencies.getApiInternalUrl());
    upstreamUrl.pathname = `/api/${path.join("/")}`;
    upstreamUrl.search = browserUrl.search;
    upstreamUrl.hash = "";

    const body =
      request.method === "GET" ? undefined : await request.arrayBuffer();
    const response = await dependencies.fetchImpl(upstreamUrl, {
      method: request.method,
      headers: allowedRequestHeaders(request),
      signal: AbortSignal.timeout(1_000),
      ...(body === undefined ? {} : { body }),
    });

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: allowedResponseHeaders(response),
    });
  } catch {
    return unavailableResponse();
  }
}
