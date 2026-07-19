import { ApiProperty } from "@nestjs/swagger";

export class HealthLiveResponse {
  @ApiProperty({ enum: ["ok"] })
  declare status: "ok";
}

export class HealthDatabaseUpResponse {
  @ApiProperty({ enum: ["up"] })
  declare database: "up";
}

export class HealthReadyResponse extends HealthLiveResponse {
  @ApiProperty({ type: HealthDatabaseUpResponse })
  declare checks: HealthDatabaseUpResponse;
}

export class HealthDatabaseDownResponse {
  @ApiProperty({ enum: ["down"] })
  declare database: "down";
}

export class HealthUnavailableResponse {
  @ApiProperty({ enum: ["error"] })
  declare status: "error";

  @ApiProperty({ type: HealthDatabaseDownResponse })
  declare checks: HealthDatabaseDownResponse;
}
