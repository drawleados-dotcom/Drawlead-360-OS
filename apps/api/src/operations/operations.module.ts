import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { OperationsController } from './operations.controller';
import { ProjectsService } from './projects.service';
import { TasksService } from './tasks.service';
import { InventoryService } from './inventory.service';
import { TeamsController } from './teams.controller';
import { TeamsService } from './teams.service';

@Module({
  imports: [RbacModule],
  providers: [ProjectsService, TasksService, InventoryService, TeamsService],
  controllers: [OperationsController, TeamsController],
  exports: [ProjectsService],
})
export class OperationsModule {}
