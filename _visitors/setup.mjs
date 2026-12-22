// Run with Node.js 22+ from a local checkout. No tokens go into the site.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const layout = join(cwd,'..','_layouts','profile.html');
const before = readFileSync(layout,'utf8');
const marker = /data-visits="[^"]*"/;
if (!marker.test(before)) throw Error('Missing data-visits in _layouts/profile.html. Apply the profile patch first.');
const allowed = /^https:\/\/ankurmali-profile-visits\.[a-z0-9-]+\.workers\.dev$/;
function deploy() {
  const dir = mkdtempSync(join(tmpdir(), 'visitor-setup-'));
  const log = join(dir, 'wrangler.jsonl');
  try {
    const task = spawnSync('npx',['--yes','wrangler@4.83.0','deploy'],{
      cwd, stdio:'inherit', shell:process.platform === 'win32',
      env:{...process.env, WRANGLER_OUTPUT_FILE_PATH:log, WRANGLER_SEND_METRICS:'false'}
    });
    if (task.error) throw task.error;
    if (task.status !== 0) throw Error('Deployment failed. The website configuration is unchanged.');
    const records = readFileSync(log,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
    return records.findLast(r=>r.type==='deploy')?.targets?.find(t=>allowed.test(t));
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
}

const endpoint = process.argv[2]?.replace(/\/$/,'') || deploy();
if (!allowed.test(endpoint)) throw Error('Pass the deployed HTTPS workers.dev URL to node _visitors/setup.mjs.');
let ready = false;
for (let attempt = 0; attempt < 6; attempt++) {
  try {
    const origin = 'https://ankurmali.github.io';
    const check = await fetch(endpoint+'/stats',{headers:{Origin:origin},redirect:'error',signal:AbortSignal.timeout(6500)});
    if (check.ok && check.headers.get('access-control-allow-origin') === origin) {
      const data = await check.json();
      if (Number.isInteger(data.all?.total) && Number.isInteger(data.month?.total)) { ready = true; break; }
    }
  } catch { /* A new workers.dev hostname can take a moment to resolve. */ }
  if (attempt < 5) await new Promise(resolve=>setTimeout(resolve,3500));
}
if (!ready) throw Error('Could not verify the new endpoint. Once it is available, run node _visitors/setup.mjs '+endpoint);
if (readFileSync(layout,'utf8') !== before) throw Error('The layout changed during setup. Re-run with '+endpoint);
writeFileSync(layout, before.replace(marker, 'data-visits="'+endpoint+'"'));
console.log('Connected the visitor map. Include _layouts/profile.html in your next commit.');
