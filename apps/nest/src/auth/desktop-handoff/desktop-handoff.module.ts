import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module.js";
import { FirebaseAdminModule } from "../firebase/firebase-admin.module.js";
import { DesktopHandoffController } from "./desktop-handoff.controller.js";
import { DesktopHandoffService } from "./desktop-handoff.service.js";

@Module({
  imports: [DatabaseModule, FirebaseAdminModule],
  controllers: [DesktopHandoffController],
  providers: [DesktopHandoffService],
})
export class DesktopHandoffModule {}
