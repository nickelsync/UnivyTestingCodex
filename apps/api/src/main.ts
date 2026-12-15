import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { APP_NAME } from '@univy/shared';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(Number(process.env.API_PORT ?? 3001));
  new Logger(APP_NAME).log(`API listening on ${await app.getUrl()}`);
}

void bootstrap();
