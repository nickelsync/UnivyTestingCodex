require('reflect-metadata');
const assert = require('node:assert/strict');
const { Body, Controller, Get, Module, Param, Post, Query } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { Throttle } = require('@nestjs/throttler');
const request = require('supertest');
const { z } = require('zod');
const { AppModule } = require('../dist/app.module.js');
const { parseApiConfig } = require('../dist/config/api-config.js');
const { configureApp } = require('../dist/configure-app.js');
const { Public } = require('../dist/modules/auth/access-policy.js');

class FixtureController {
  submit(id, page, body) {
    return { id, page, body };
  }

  limited() {
    return { ok: true };
  }

  fail() {
    throw new Error('Internal fixture diagnostic');
  }
}

Controller('fixture')(FixtureController);
const fixture = FixtureController.prototype;
Post(':id')(fixture, 'submit', Object.getOwnPropertyDescriptor(fixture, 'submit'));
Reflect.defineMetadata('design:paramtypes', [String, Number, Object], fixture, 'submit');
Param('id', { schema: z.uuid() })(fixture, 'submit', 0);
Query('page', { schema: z.string().regex(/^[1-9]\d*$/).transform(Number) })(fixture, 'submit', 1);
Body({ schema: z.strictObject({ name: z.string().trim().min(1) }) })(fixture, 'submit', 2);
Get('limited')(fixture, 'limited', Object.getOwnPropertyDescriptor(fixture, 'limited'));
Throttle({ default: { limit: 2, ttl: 60_000 } })(fixture, 'limited', Object.getOwnPropertyDescriptor(fixture, 'limited'));
Get('fail')(fixture, 'fail', Object.getOwnPropertyDescriptor(fixture, 'fail'));
for (const name of ['submit', 'limited', 'fail']) {
  Public()(fixture, name, Object.getOwnPropertyDescriptor(fixture, name));
}

class FixtureModule {}
Module({ imports: [AppModule], controllers: [FixtureController] })(FixtureModule);

async function withApi(env, run, appModule = AppModule) {
  const config = parseApiConfig({ NODE_ENV: 'test', ...env });
  const app = await NestFactory.create(appModule, { logger: false });
  try {
    configureApp(app, config);
    await app.init();
    await run(request(app.getHttpServer()));
  } finally {
    await app.close();
  }
}

test('validates bootstrap settings and reports only the names of invalid variables', () => {
  assert.deepEqual(parseApiConfig({}), {
    API_PORT: 3001, WEB_ORIGIN: 'http://localhost:3000', NODE_ENV: 'development',
  });
  assert.deepEqual(parseApiConfig({ API_PORT: '0', WEB_ORIGIN: 'https://study.example/', NODE_ENV: 'production' }), {
    API_PORT: 0, WEB_ORIGIN: 'https://study.example', NODE_ENV: 'production',
  });
  assert.throws(() => parseApiConfig({ API_PORT: '65536', WEB_ORIGIN: 'https://study.example/path', NODE_ENV: 'invalid' }), {
    message: 'Invalid API configuration: API_PORT, WEB_ORIGIN, NODE_ENV',
  });
  for (const WEB_ORIGIN of ['*', 'file:///tmp', 'https://study.example?view=all', 'https://name@study.example']) {
    assert.throws(() => parseApiConfig({ WEB_ORIGIN }), { message: 'Invalid API configuration: WEB_ORIGIN' });
  }
});

test('returns the API error contract for unknown routes and unexpected exceptions', async () => {
  await withApi({}, async (api) => {
    await api.get('/unknown-route').expect('Content-Type', /json/).expect(404, {
      code: 'NOT_FOUND', message: 'Not Found',
    });
    await api.get('/fixture/fail').expect(500, {
      code: 'INTERNAL_SERVER_ERROR', message: 'Internal Server Error',
    });
  }, FixtureModule);
});

test('validates and transforms route parameters, query parameters, and request bodies', async () => {
  const id = '8ec657db-fd90-4078-8ff2-c5102891810f';
  await withApi({}, async (api) => {
    await api.post(`/fixture/${id}?page=2`).send({ name: ' Univy ' }).expect(201, {
      id, page: 2, body: { name: 'Univy' },
    }).expect('X-RateLimit-Limit', '120');

    for (const [route, body] of [
      ['/fixture/invalid?page=1', { name: 'Univy' }],
      [`/fixture/${id}?page=invalid`, { name: 'Univy' }],
      [`/fixture/${id}?page=1`, { name: 'Univy', extra: 'not allowed' }],
    ]) {
      const { body: error } = await api.post(route).send(body).expect(400);
      assert.equal(error.code, 'VALIDATION_ERROR');
      assert.equal(error.message, 'Invalid request');
      assert.equal(error.details.length, 1);
      assert.deepEqual(Object.keys(error.details[0]), ['path']);
    }

    await api.post(`/fixture/${id}?page=1`).type('json').send('{').expect(400, {
      code: 'BAD_REQUEST', message: 'Bad Request',
    });
  }, FixtureModule);
});

test('enforces the controller rate limit and sends Retry-After with the normalized 429', async () => {
  await withApi({}, async (api) => {
    await api.get('/fixture/limited').expect('X-RateLimit-Remaining', '1').expect(200);
    await api.get('/fixture/limited').expect('X-RateLimit-Remaining', '0').expect(200);
    await api.get('/fixture/limited').expect('Retry-After', /^\d+$/).expect(429, {
      code: 'TOO_MANY_REQUESTS', message: 'Too Many Requests',
    });
  }, FixtureModule);
});

test('allows CORS only for the configured browser origin', async () => {
  const origin = 'https://study.example';
  await withApi({ WEB_ORIGIN: origin }, async (api) => {
    await api.options('/fixture').set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type')
      .expect('Access-Control-Allow-Origin', origin)
      .expect('Access-Control-Allow-Headers', /Authorization/i)
      .expect(204);

    const { headers } = await api.options('/fixture').set('Origin', 'https://other.example')
      .set('Access-Control-Request-Method', 'POST').expect(204);
    assert.equal(headers['access-control-allow-origin'], undefined);
  });
});

test('serves Swagger UI and bearer-auth OpenAPI JSON outside production', async () => {
  await withApi({}, async (api) => {
    await api.get('/docs').expect('Content-Type', /html/).expect(200);
    const { body } = await api.get('/openapi.json').expect('Content-Type', /json/).expect(200);
    assert.match(body.openapi, /^3\./);
    assert.equal(body.info.title, 'Univy API');
    assert.equal(body.components.securitySchemes.bearer.scheme, 'bearer');
    const operation = body.paths['/fixture/{id}'].post;
    assert.equal(operation.requestBody.content['application/json'].schema.properties.name.type, 'string');
  }, FixtureModule);

  await withApi({ NODE_ENV: 'production' }, async (api) => {
    await api.get('/docs').expect(404);
    await api.get('/openapi.json').expect(404);
  });
});
