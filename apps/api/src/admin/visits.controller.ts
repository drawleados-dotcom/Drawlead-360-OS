import { Body, Controller, Headers, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Public } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export class RecordVisitDto {
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  visitorId!: string;

  @IsString()
  @MaxLength(200)
  path!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  referrer?: string;
}

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

/**
 * Public beacon the landing page calls once per browser session. Feeds the
 * visit counts on the Super Admin dashboard. A small per-IP limit keeps a
 * script from flooding the table; extra calls are dropped silently.
 */
@ApiTags('analytics')
@Controller('analytics')
export class VisitsController {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Post('visits')
  @HttpCode(204)
  async record(
    @Body() dto: RecordVisitDto,
    @Ip() socketIp: string,
    @Headers('x-forwarded-for') forwarded?: string,
  ): Promise<void> {
    // Behind the reverse proxy the socket IP is the proxy's; use the client's.
    const ip = forwarded?.split(',')[0]?.trim() || socketIp;
    if (!this.allow(ip)) return;
    await this.prisma.pageVisit.create({
      data: {
        visitorId: dto.visitorId,
        path: dto.path,
        referrer: dto.referrer || null,
      },
    });
  }

  private allow(ip: string): boolean {
    const now = Date.now();
    if (this.hits.size > 10_000) {
      for (const [key, v] of this.hits) if (v.resetAt < now) this.hits.delete(key);
    }
    const entry = this.hits.get(ip);
    if (!entry || entry.resetAt < now) {
      this.hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
      return true;
    }
    entry.count += 1;
    return entry.count <= MAX_PER_WINDOW;
  }
}
