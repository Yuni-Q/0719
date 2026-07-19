import "reflect-metadata";

import { bootstrap } from "./bootstrap.js";

void bootstrap().catch(() => {
  console.error(
    JSON.stringify({
      level: "error",
      code: "BOOTSTRAP_FAILED",
      message: "API bootstrap failed",
    }),
  );
  process.exitCode = 1;
});
