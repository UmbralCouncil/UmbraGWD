const { spawnSync } = require('node:child_process');
const systemElectron = spawnSync('/bin/sh', ['-c', 'command -v electron'], { encoding: 'utf8' });
const executable = process.env.UMBRA_ELECTRON_PATH || (systemElectron.status === 0 ? systemElectron.stdout.trim() : require('electron'));
const result = spawnSync(executable, ['.', ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
