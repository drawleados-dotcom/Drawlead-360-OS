import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { SuperAdminGuard } from '../admin/super-admin.guard';
import { ConsultingAccess } from './consulting-access';
import { ConsultingService } from './consulting.service';
import { ConsultingClientsService } from './consulting-clients.service';
import { ConsultingRecordsService } from './consulting-records.service';
import { ConsultingMeetingsService } from './consulting-meetings.service';
import { ConsultingDocumentsService } from './consulting-documents.service';
import { ConsultingProjectsService } from './consulting-projects.service';
import { ConsultingReminderScheduler } from './consulting-reminders.service';
import {
  ConsultingClientsController,
  ConsultingController,
  ConsultingDocumentsController,
  ConsultingMeetingsController,
  ConsultingProjectsController,
  ConsultingRecordsController,
} from './consulting.controller';
import { OsConfigService } from './os-config.service';
import { OsConfigController } from './os-config.controller';

/**
 * Consulting OS + the platform OS Configuration Manager.
 *
 * - /admin/os-config/*  Super Admin: operation library, per-sub-category draft,
 *   publish, versions, preview (OsConfigController).
 * - /consulting/*       Workspaces of the 14 Consulting sub-categories; every
 *   route is product-gated and checks the operation is in the business's
 *   published configuration for the caller's role.
 */
@Module({
  imports: [RbacModule],
  providers: [
    SuperAdminGuard,
    OsConfigService,
    ConsultingAccess,
    ConsultingService,
    ConsultingClientsService,
    ConsultingRecordsService,
    ConsultingMeetingsService,
    ConsultingDocumentsService,
    ConsultingProjectsService,
    ConsultingReminderScheduler,
  ],
  controllers: [
    OsConfigController,
    ConsultingController,
    ConsultingClientsController,
    ConsultingRecordsController,
    ConsultingMeetingsController,
    ConsultingDocumentsController,
    ConsultingProjectsController,
  ],
})
export class ConsultingOsModule {}
