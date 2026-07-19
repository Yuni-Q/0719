import { HealthController } from "./health.controller.js";

export const API_CONTROLLER_TYPES = [HealthController] as const;

export {
  HealthDatabaseDownResponse,
  HealthDatabaseUpResponse,
  HealthLiveResponse,
  HealthReadyResponse,
  HealthUnavailableResponse,
} from "./health.responses.js";
