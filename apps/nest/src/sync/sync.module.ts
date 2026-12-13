import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../auth/entitlements/entitlements.module.js";
import { CreditsModule } from "../credits/credits.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { SyncAccessGuard } from "./access/sync-access.guard.js";
import { SyncAccessService } from "./access/sync-access.service.js";
import { EventLogHarvester } from "./event-log-harvester.js";
import { EventLogProjectionService } from "./event-log-projection.service.js";
import { ProjectionWorker } from "./projection.worker.js";
import { ProjectionChargeService } from "./projection-charge.service.js";
import { SyncCompactionService } from "./sync-compaction.service.js";
import { SyncController } from "./sync.controller.js";
import { SyncPullService } from "./sync-pull.service.js";
import { SyncPushService } from "./sync-push.service.js";

@Module({
  imports: [DatabaseModule, CreditsModule, EntitlementsModule],
  controllers: [SyncController],
  providers: [
    EventLogHarvester,
    EventLogProjectionService,
    ProjectionWorker,
    ProjectionChargeService,
    SyncPushService,
    SyncPullService,
    SyncCompactionService,
    SyncAccessService,
    SyncAccessGuard,
  ],
  exports: [EventLogProjectionService],
})
export class SyncModule {}
