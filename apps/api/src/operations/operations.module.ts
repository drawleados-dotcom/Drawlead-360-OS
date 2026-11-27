import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { OperationsController } from './operations.controller';
import { ProjectsService } from './projects.service';
import { TasksService } from './tasks.service';
import { InventoryService } from './inventory.service';

@Module({
  imports: [RbacModule],
  providers: [ProjectsService, TasksService, InventoryService],
  controllers: [OperationsController],
  exports: [ProjectsService],
})
export class OperationsModule {}
