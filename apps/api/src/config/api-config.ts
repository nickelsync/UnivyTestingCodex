import { z } from 'zod';

const webOrigin = z.url().transform((value, context) => {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.href !== `${url.origin}/`) {
    context.addIssue({ code: 'custom', message: 'Expected an HTTP(S) origin' });
    return z.NEVER;
  }
  return url.origin;
});

const apiConfigSchema = z.object({
  API_PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(0).max(65_535)).default(3001),
  WEB_ORIGIN: webOrigin.default('http://localhost:3000'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type ApiConfig = z.output<typeof apiConfigSchema>;

export function parseApiConfig(env: NodeJS.ProcessEnv): ApiConfig {
  const result = apiConfigSchema.safeParse(env);
  if (!result.success) {
    const keys = result.error.issues.map(({ path }) => path.join('.')).join(', ');
    throw new Error(`Invalid API configuration: ${keys}`);
  }
  return result.data;
}
