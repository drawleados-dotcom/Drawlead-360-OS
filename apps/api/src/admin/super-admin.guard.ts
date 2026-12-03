import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { RequestWithUser } from '../common/types';
import { PLATFORM_CAN_KEY, PlatformCapability, capabilitiesOf } from './platform-access';

/**
 * Allows only platform super-admins (users.isSuperAdmin), and only for what
 * their platform role permits. Role and flag are read from the database on
 * every request so a change takes effect at once.
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    if (!req.user?.isSuperAdmin) {
      throw new ForbiddenException('Platform admin access required');
    }
    const staff = await this.prisma.user.findUnique({
      where: { id: req.user.id },
      select: { isSuperAdmin: true, status: true, platformRole: true },
    });
    if (!staff?.isSuperAdmin || staff.status !== 'ACTIVE') {
      throw new ForbiddenException('Platform admin access required');
    }
    const needed =
      this.reflector.getAllAndOverride<PlatformCapability | undefined>(PLATFORM_CAN_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? (req.method === 'GET' ? 'view' : 'catalog');
    if (!capabilitiesOf(staff.platformRole).includes(needed)) {
      throw new ForbiddenException('Your Super Admin role does not allow this action');
    }
    return true;
  }
}
