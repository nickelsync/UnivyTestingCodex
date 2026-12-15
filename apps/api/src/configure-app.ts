import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { APP_NAME } from '@univy/shared';
import type { ApiConfig } from './config/api-config';

export function configureApp(app: INestApplication, config: ApiConfig): void {
  app.enableCors({
    origin: [config.WEB_ORIGIN],
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  });

  if (config.NODE_ENV !== 'production') {
    const openApi = new DocumentBuilder().setTitle(`${APP_NAME} API`).setVersion('0.0.0').addBearerAuth().build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, openApi), {
      raw: ['json'],
      jsonDocumentUrl: '/openapi.json',
    });
  }
}
