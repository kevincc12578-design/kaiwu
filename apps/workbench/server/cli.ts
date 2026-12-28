import { DEFAULT_CONTROL_PORT, DEFAULT_PREVIEW_PORT } from '@kaiwu/core-contracts';
import { createRealWorkbenchBackend, startWorkbenchServers } from './index.js';

async function main() {
  const controlPort = Number(process.env['KAIWU_CONTROL_PORT'] ?? DEFAULT_CONTROL_PORT);
  const previewPort = Number(process.env['KAIWU_PREVIEW_PORT'] ?? DEFAULT_PREVIEW_PORT);
  const controlOrigin = `http://127.0.0.1:${controlPort}`;

  const running = await startWorkbenchServers({
    controlPort,
    previewPort,
    deps: createRealWorkbenchBackend({ controlOrigin, dataDir: process.env.KAIWU_DATA_DIR, trustRootDir: process.env.KAIWU_TRUST_ROOT_DIR }),
  });

  process.stdout.write(
    `[kaiwu-workbench] Control Server: ${running.controlUrl}\n` +
      `[kaiwu-workbench] Preview Origin: ${running.previewOrigin}\n`,
  );

  const shutdown = async () => {
    await running.close();
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });
}

void main();
