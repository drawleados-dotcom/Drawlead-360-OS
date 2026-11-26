import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { RequestWithUser } from '../common/types';

/** Allows only platform super-admins (users.isSuperAdmin). */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    if (!req.user?.isSuperAdmin) {
      throw new ForbiddenException('Platform admin access required');
    }
    return true;
  }
}
