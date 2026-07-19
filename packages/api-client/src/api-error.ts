export interface ApiErrorOptions {
  status: number | null;
  code: "UPSTREAM_ERROR" | "NETWORK_ERROR";
  message: string;
  body: unknown;
}

export class ApiError extends Error {
  readonly status: number | null;
  readonly code: ApiErrorOptions["code"];
  readonly body: unknown;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.body = options.body;
  }
}
