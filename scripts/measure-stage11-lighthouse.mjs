import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';

const toolsDir = process.env.STAGE11_TOOLS_DIR || '/tmp/mercaremate-e11-tools';
const require = createRequire(pathToFileURL(toolsDir + '/package.json'));
const { default: lighthouse } = await import(pathToFileURL(require.resolve('lighthouse')));
const { launch } = await import(pathToFileURL(require.resolve('chrome-launcher')));
const origin = 'http://127.0.0.1:5183/';
const server = await fetch(origin, { redirect: 'error' });
if (!server.ok) throw new Error('Inicia el servidor compilado local de la Etapa 11 en el puerto 5183.');
if (!process.env.CHROME_PATH) throw new Error('Define CHROME_PATH con el ejecutable local de Chromium.');
const chrome = await launch({ chromePath: process.env.CHROME_PATH,
  chromeFlags: ['--headless', '--no-proxy-server', '--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const runs = Number(process.env.STAGE11_LH_RUNS || 1);
const label = process.env.STAGE11_LH_LABEL;
if (!Number.isInteger(runs) || runs < 1 || runs > 5 || (label && !/^[a-z0-9-]+$/.test(label))) {
  await chrome.kill();
  throw new Error('Configuración inválida de las repeticiones.');
}
const profiles = process.env.STAGE11_LH_DESKTOP_ONLY === 'true' ? ['desktop'] : ['desktop', 'mobile'];
try {
  for (let run = 1; run <= runs; run++) for (const formFactor of profiles) {
    const desktop = formFactor === 'desktop';
    const { lhr } = await lighthouse(origin, {
      port: chrome.port, output: 'json', onlyCategories: ['performance'], logLevel: 'error',
    }, { extends: 'lighthouse:default', settings: { formFactor,
      ...(desktop ? {
        screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
        throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 },
      } : {}) } });
    const name = label ? `${label}-${formFactor}-${run}` : formFactor;
    await writeFile('/tmp/mercaremate-e11-lh-' + name + '.json', JSON.stringify(lhr));
  }
} finally {
  await chrome.kill();
}
