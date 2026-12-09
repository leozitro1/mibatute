import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const command = process.argv[2];
const argumentsByCommand = {
  legal: ['stage11-legal-local.sql'],
  seed: ['stage11-seed-local.sql', 'size'],
  scale: ['stage11-scale-local.sql', 'size'],
  verify: ['stage11-verify-local.sql'],
};
assert.ok(Object.hasOwn(argumentsByCommand, command), 'Usa legal, seed, scale o verify.');
const [filename, argument] = argumentsByCommand[command];
const size = process.argv[3] || '2000';
assert.ok(!argument || ['2000', '10000', '50000'].includes(size));
assert.ok(!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT, 'Se requiere el contexto local de Docker Desktop.');
const docker = ['/usr/local/bin/docker', '/Applications/Docker.app/Contents/Resources/bin/docker'];
const executable = docker.find(existsSync) || 'docker';
const context = execFileSync(executable, ['context', 'show'], { encoding: 'utf8' }).trim();
const address = execFileSync(executable, ['context', 'inspect', context, '--format', '{{.Endpoints.docker.Host}}'], { encoding: 'utf8' }).trim();
assert.ok(address.startsWith('unix:///'), 'Solo se acepta el socket local de Docker.');
const container = 'supabase_db_mibatute';
const inspection = JSON.parse(execFileSync(executable, ['inspect', container], { encoding: 'utf8' }))[0];
assert.equal(inspection.Name, '/' + container);
assert.ok(inspection.State.Running);
assert.equal(inspection.NetworkSettings.Ports['5432/tcp']?.[0]?.HostPort, '54322');
const input = Buffer.concat([Buffer.from("set stage11.local_fixture = 'mibatute-docker-socket';\n"),
  readFileSync(new URL(filename, import.meta.url))]);
execFileSync(executable, ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres',
  '-X', '-v', 'ON_ERROR_STOP=1', '-v', 'fixture_size=' + size], { input, stdio: ['pipe', 'inherit', 'inherit'] });
