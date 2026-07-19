import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

export interface DatabaseReadiness {
  check(): Promise<{ database: "up" }>;
}

export class ReadinessUnavailableError extends Error {
  constructor() {
    super("Database readiness check failed");
    this.name = "ReadinessUnavailableError";
  }
}

const READINESS_DEADLINE_MS = 500;

@Injectable()
export class TypeOrmDatabaseReadiness implements DatabaseReadiness {
  constructor(private readonly dataSource: DataSource) {}

  async check(): Promise<{ database: "up" }> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(
        () => reject(new ReadinessUnavailableError()),
        READINESS_DEADLINE_MS,
      );
    });

    try {
      await Promise.race([this.dataSource.query("SELECT 1"), deadline]);
      return { database: "up" };
    } catch {
      throw new ReadinessUnavailableError();
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }
}
