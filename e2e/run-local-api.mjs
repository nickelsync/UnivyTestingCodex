import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { URL } from 'node:url';
import { localSupabase } from './local-supabase.ts';

const local = localSupabase();
const result = spawnSync(process.execPath, [
  '--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--runInBand', '--roots', 'test',
], {
  cwd: new URL('../apps/api', import.meta.url),
  env: {
    ...process.env,
    UNIVY_LOCAL_AUTH_TEST: '1',
    SUPABASE_URL: local.url,
    SUPABASE_PUBLISHABLE_KEY: local.publicKey,
    SUPABASE_SECRET_KEY: local.adminKey,
    DATABASE_URL: local.database,
  },
  stdio: 'inherit',
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
