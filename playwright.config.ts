import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const port = Number(process.env.E2E_PORT ?? 4173);
const base = process.env.BASE_PATH ?? '/hop.gamebus.eu';
const baseURL = `http://127.0.0.1:${port}${base}/`;

export default defineConfig({
	testDir: defineBddConfig({ features: 'tests/features/*.feature', steps: 'tests/steps/*.ts' }),
	fullyParallel: true,
	workers: 3,
	use: { baseURL, trace: 'retain-on-failure', hasTouch: true },
	webServer: [
		{
			command: 'npm run build && npm run preview',
			env: { BASE_PATH: base, VITE_GAMEBUS_ORIGINS: 'http://127.0.0.1:4280', PORT: String(port) },
			url: baseURL,
			timeout: 180_000
		},
		{
			command: 'node scripts/test-host.mjs',
			url: 'http://127.0.0.1:4280/'
		}
	]
});
