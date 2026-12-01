import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['log', 'warn', 'error'] });
  app.use(helmet());
  app.enableCors({ origin: (process.env.CORS_ORIGIN ?? '').split(',').filter(Boolean).length ? process.env.CORS_ORIGIN!.split(',') : true, credentials: true });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT || 3001);
  await app.listen(port);
  console.log(`Pantry Pilot API listening on http://localhost:${port}`);
}
bootstrap();
