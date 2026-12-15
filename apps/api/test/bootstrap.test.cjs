require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const request = require('supertest');
const { AppModule } = require('../dist/app.module.js');

test('returns a JSON 404 for an unknown route', async () => {
  const app = await NestFactory.create(AppModule, { logger: false });

  try {
    await app.init();
    await request(app.getHttpServer())
      .get('/unknown-route')
      .expect('Content-Type', /json/)
      .expect(404, {
        message: 'Cannot GET /unknown-route',
        error: 'Not Found',
        statusCode: 404,
      });
  } finally {
    await app.close();
  }
});
