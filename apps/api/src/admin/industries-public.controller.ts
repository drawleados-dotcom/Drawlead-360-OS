import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../common/decorators';

/**
 * The live industry directory for signup / "new business" pickers: only the
 * industries the Super Admin has enabled. Read-only and public (the list is
 * shown before sign-in); it carries no tenant data.
 */
@ApiTags('industries')
@Controller('industries')
export class IndustriesPublicController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  list() {
    return this.prisma.industry.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: { key: true, category: true, subIndustry: true, label: true, sortOrder: true },
    });
  }
}
