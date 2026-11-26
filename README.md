# Hop

Hop is a desert runner for standalone play or a GameBus iframe. Jump over a cactus to score a point. Tap the playfield, press Space or Arrow Up, or select clap mode before playing. Only clap mode asks for a microphone. Its detector processes sound on the device; no recordings are stored or uploaded.

## Local development

Use Node 22.18 or later and npm. The checkout is self-contained.

```sh
npm ci
npm run dev
```

To reproduce the repository-subpath deployment locally:

```sh
BASE_PATH=/hop.gamebus.eu npm run build
BASE_PATH=/hop.gamebus.eu npm run preview
```

Open `http://127.0.0.1:4173/hop.gamebus.eu/`. Append `?inputMode=clap` to preselect the microphone. The deployed site must use HTTPS for clap mode. For GameBus, set the allowed parent origins **when building**, and configure the host as described in [GAMEBUS_INTEGRATION.md](GAMEBUS_INTEGRATION.md).

## Verification

```sh
npx playwright install chromium
npm run check
npm test
```

The browser suite builds and serves the static app under `/hop.gamebus.eu/`. It drives the same runner as the game with a seeded obstacle sequence and a controlled clock. Acoustic tests use generated PCM and the production worklet, not a recognition model or a microphone recording.

**Hardware checks still required:** on a representative phone and desktop, record the device/browser, missed claps out of 20 attempts, false jumps during speech/typing/desk taps, and clap-to-visible-jump latency. Repeat near two devices and record whether both jump. Synthetic tests cannot establish those rates, and Hop does not distinguish which player clapped.
