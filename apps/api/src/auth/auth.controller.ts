import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { DemoLoginDto, LoginDto, RefreshDto, RegisterDto } from './auth.dto';
import { Public } from '../common/decorators';
import { RequestWithUser, requestMeta } from '../common/types';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: RequestWithUser) {
    return this.auth.register(dto, requestMeta(req));
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: RequestWithUser) {
    return this.auth.login(dto, requestMeta(req));
  }

  /** Signs a visitor into the shared demo workspace for one industry. */
  @Public()
  @Post('demo')
  @HttpCode(200)
  demo(@Body() dto: DemoLoginDto, @Req() req: RequestWithUser) {
    return this.auth.demoLogin(dto.industryKey, requestMeta(req));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto, @Req() req: RequestWithUser) {
    return this.auth.refresh(dto.refreshToken, requestMeta(req));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Body() dto: RefreshDto): Promise<void> {
    await this.auth.logout(dto.refreshToken);
  }
}
