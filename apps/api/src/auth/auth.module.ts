import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { MeController } from './me.controller';
import { JwtStrategy } from './jwt.strategy';
import { RbacModule } from '../rbac/rbac.module';

@Module({
  imports: [
    PassportModule,
    RbacModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: {
          // jsonwebtoken types expect a template-literal StringValue; the env
          // value ('15m', '1h', …) is valid at runtime.
          expiresIn: (config.get<string>('JWT_ACCESS_TTL') ?? '15m') as unknown as number,
        },
      }),
    }),
  ],
  providers: [AuthService, JwtStrategy],
  controllers: [AuthController, MeController],
  exports: [AuthService],
})
export class AuthModule {}
