import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
  type LoggerService,
} from "@nestjs/common";

import { ReadinessUnavailableError } from "../health/typeorm-database-readiness.js";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: LoggerService = new Logger(HttpExceptionFilter.name),
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<{
      status(code: number): { json(body: unknown): void };
    }>();

    if (exception instanceof ReadinessUnavailableError) {
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        status: "error",
        checks: { database: "down" },
      });
      return;
    }

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    this.logger.error("Unhandled request failure", {
      code: "INTERNAL_ERROR",
    });
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      code: "INTERNAL_ERROR",
      message: "Internal server error",
    });
  }
}
