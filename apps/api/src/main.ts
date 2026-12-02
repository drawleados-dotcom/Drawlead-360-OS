import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  // Disable the default body parser so we can raise the size limit (page HTML
  // uploads can be large).
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
    bodyParser: false,
  });

  const bodyLimit = process.env.API_BODY_LIMIT ?? '12mb';
  app.use(
    json({
      limit: bodyLimit,
      // The WhatsApp webhook signature is an HMAC of the exact bytes Meta sent.
      verify: (req, _res, buf) => {
        if (req.url?.includes('/retail/whatsapp/webhook')) (req as unknown as { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );
  app.use(urlencoded({ extended: true, limit: bodyLimit }));

  const prefix = process.env.API_GLOBAL_PREFIX ?? 'api';
  app.setGlobalPrefix(prefix);

  app.use(helmet());
  app.use(cookieParser());
  // API data must never come from the browser's or a proxy's cache. Handlers
  // that serve files set their own Cache-Control, which overrides this default.
  app.use((_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Drawlead OS API')
    .setDescription('Phase 1 — foundation, auth, tenancy, RBAC')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${prefix}/docs`, app, document);

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  Logger.log(`Drawlead OS API → http://localhost:${port}/${prefix}`, 'Bootstrap');
  Logger.log(`Swagger docs    → http://localhost:${port}/${prefix}/docs`, 'Bootstrap');
}

void bootstrap();
