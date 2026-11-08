/**
 * Store the local push-drain URL and secret key in Supabase Vault.
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment.
 * Does not print those values. Nothing here is committed.
 *
 * Local Postgres reaches Kong as http://kong:8000, not the host URL.
 */
import { spawnSync } from 'node:child_process';

const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const api = process.env.SUPABASE_URL ?? '';
if (!key || !api) {
  console.error(
    'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (supabase status -o env). See docs/VERIFY_LOCALLY.md',
  );
  process.exit(1);
}

const projectUrl = /127\.0\.0\.1|localhost/.test(api) ? 'http://kong:8000' : api.replace(/\/$/, '');

const sql = `
delete from vault.secrets where name in ('project_url', 'secret_key');
select vault.create_secret($$${projectUrl}$$, 'project_url', 'push-dispatch base url');
select vault.create_secret($$${key}$$, 'secret_key', 'push-dispatch bearer');
`;

const result = spawnSync(
  'docker',
  [
    'exec',
    '-i',
    'supabase_db_saferadius',
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
  ],
  { input: sql, encoding: 'utf8' },
);

if (result.status !== 0) {
  console.error('Vault update failed. Is the local Supabase database container running?');
  process.exit(result.status ?? 1);
}

console.log('Push drain Vault secrets stored (values not printed).');
