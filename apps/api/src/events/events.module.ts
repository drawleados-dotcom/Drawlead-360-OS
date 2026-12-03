import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SuperAdminGuard } from '../admin/super-admin.guard';
import { EventPagesController, EventsPublicController, EventsStaffController } from './events.controller';
import { EventsService } from './events.service';
import { EventWhatsappService } from './event-whatsapp.service';
import { EventLeadSyncService } from './event-lead-sync.service';

/** Exhibition events (BNI BOSS 2026): tablet registrations, preview queue, screens and analytics. */
@Module({
  imports: [AuthModule],
  providers: [EventsService, EventWhatsappService, EventLeadSyncService, SuperAdminGuard],
  controllers: [EventsPublicController, EventPagesController, EventsStaffController],
})
export class EventsModule {}
