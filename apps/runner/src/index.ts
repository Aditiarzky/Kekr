import { config } from './config.js';
import { RunnerApi } from './api.js';
import { GosomDockerAdapter } from './adapters/gosom-docker.js';
import { runRunner } from './lifecycle.js';

async function main(): Promise<void> {
  if (config.SCRAPER_MODE !== 'cli') {
    throw new Error(`SCRAPER_MODE=${config.SCRAPER_MODE} belum didukung; gunakan "cli".`);
  }

  const shutdown = new AbortController();
  const requestShutdown = (signal: NodeJS.Signals) => {
    console.info(`[runner] ${signal} diterima; menyelesaikan shutdown.`);
    shutdown.abort(signal);
  };
  const onSigint = () => requestShutdown('SIGINT');
  const onSigterm = () => requestShutdown('SIGTERM');
  process.once('SIGINT', onSigint);
  process.once('SIGTERM', onSigterm);

  const api = new RunnerApi();
  const adapter = new GosomDockerAdapter({
    image: config.SCRAPER_DOCKER_IMAGE,
    timeoutSeconds: config.SCRAPER_TIMEOUT_SECONDS,
  });

  console.info(`[runner] ${config.RUNNER_ID} berjalan; image ${config.SCRAPER_DOCKER_IMAGE}.`);
  await runRunner(api, adapter, config.JOB_POLL_SECONDS, shutdown.signal);
  console.info('[runner] Shutdown selesai.');
}

main().catch((error: unknown) => {
  console.error('Runner berhenti karena konfigurasi atau kesalahan fatal:', error);
  process.exitCode = 1;
});
