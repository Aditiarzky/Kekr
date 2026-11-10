import { config } from './config.js';

async function main(): Promise<void> {
  console.error(
    `Runner ${config.RUNNER_ID} belum dijalankan: adapter Docker gosom/google-maps-scraper untuk mode ${config.SCRAPER_MODE} belum dipasang.`
  );
  process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error('Runner berhenti karena konfigurasi atau kesalahan fatal:', error);
  process.exitCode = 1;
});
