const process = require('node:process');
const { existsSync } = require('node:fs');
const { dirname, join } = require('node:path');
const console = require('node:console');
const { createClient } = require('@supabase/supabase-js');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('../dist/generated/prisma/client.js');
const { termsVersion, privacyVersion } = require('@univy/shared');

const people = [
  { key: 'mentor', nickname: 'Rani Mentor', tag: 'mentor', discoverable: true },
  { key: 'student', nickname: 'Dimas Pelajar', tag: 'student', discoverable: true },
  { key: 'private', nickname: 'Nara Pelajar', tag: 'student', discoverable: false },
];
const rooms = [
  { id: '84142561-f434-450d-b3ea-fbc14bb6eed9', name: 'Belajar SQL', category: 'Teknologi', tags: ['SQL'], visibility: 'public', level: 'beginner' },
  { id: '3e67c7b9-527e-47ec-97bf-2c40b00baf1f', name: 'Diskusi Algoritma', category: 'Teknologi', tags: ['Algoritma'], visibility: 'private', level: 'intermediate' },
];

async function main() {
  const config = join(dirname(require.resolve('../package.json')), '.env');
  if (existsSync(config)) process.loadEnvFile(config);
  const password = process.env.UNIVY_SEED_PASSWORD;
  if (!password || [...password].length < 8) throw new Error('Set UNIVY_SEED_PASSWORD to a local test password of at least 8 characters.');
  const { localSupabase } = await import('../../../e2e/local-supabase.ts');
  const local = localSupabase();
  const auth = createClient(local.url, local.adminKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.admin;
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: local.database }) });

  try {
    const accounts = await Promise.all(people.map(async (person) => {
      const email = `univy-seed-${person.key}@example.test`;
      const [existing] = await db.$queryRaw`
        SELECT id, raw_app_meta_data->>'univy_seed' AS seed
        FROM auth.users WHERE email = ${email}
      `;
      if (existing) {
        if (existing.seed !== person.key) throw new Error('A seed address belongs to an unrelated account.');
        return { ...person, id: existing.id };
      }
      const { data, error } = await auth.createUser({
        email, password, email_confirm: true, app_metadata: { univy_seed: person.key },
      });
      if (error || !data.user) throw new Error('Could not create a local seed account.');
      return { ...person, id: data.user.id };
    }));

    await db.$transaction(async (tx) => {
      for (const { id, nickname, tag, discoverable } of accounts) {
        await tx.profile.createMany({ data: { id, nickname, tag }, skipDuplicates: true });
        await tx.userPreferences.createMany({ data: { userId: id, discoverable }, skipDuplicates: true });
        await tx.termsAcceptance.createMany({
          data: { userId: id, termsVersion, privacyVersion, ageConfirmed: true }, skipDuplicates: true,
        });
      }

      const owner = accounts[0].id;
      for (const room of rooms) {
        const { count } = await tx.room.createMany({ data: room, skipDuplicates: true });
        if (!count) continue;
        await tx.roomMember.create({ data: { roomId: room.id, userId: owner, role: 'owner' } });
        await tx.roomChannel.create({ data: { roomId: room.id, name: 'general' } });
      }
    });
    console.log('Local discovery seed ready: three test users and two rooms.');
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message.split('\n')[0] : 'Local discovery seed failed.');
  process.exitCode = 1;
});
