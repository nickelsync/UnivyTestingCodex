import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnvFile } from 'node:process';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { APP_NAME } from '@univy/shared';
import { AppModule } from './app.module';
import { parseApiConfig } from './config/api-config';
import { configureApp } from './configure-app';

async function bootstrap() {
  const envFile = join(__dirname, '..', '.env');
  if (existsSync(envFile)) loadEnvFile(envFile);
  const config = parseApiConfig(process.env);
  const app = await NestFactory.create(AppModule);
  configureApp(app, config);
  await app.listen(config.API_PORT);
  new Logger(APP_NAME).log(`API listening on ${await app.getUrl()}`);
}

void bootstrap();
