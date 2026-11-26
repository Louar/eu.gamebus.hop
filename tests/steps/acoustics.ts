import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { fixture } from '../fixtures/pcm';

const { Given, When, Then } = createBdd();
const expected = { silence: 0, ring: 1, pair: 2, tone: 1, soft: 1, noisy: 1, cooldown: 1 };
const counts = new WeakMap<Page, Record<string, number>>();

When('the browser renders the acoustic fixtures at {int} Hz', async ({ page }, rate: number) => {
	await page.goto('./');
	const observed: Record<string, number> = {};
	for (const kind of Object.keys(expected)) {
		const data = Buffer.from(fixture(rate, kind).buffer).toString('base64');
		observed[kind] = await page.evaluate(
			async ({ data, rate }) => {
				const samples = new Float32Array(
					Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer
				);
				const ctx = new OfflineAudioContext(1, samples.length, rate);
				await ctx.audioWorklet.addModule(new URL('audio/clap-worklet.js', location.href));
				const processor = new AudioWorkletNode(ctx, 'hop-clap');
				const events: string[] = [];
				processor.port.onmessage = ({ data }) => events.push(String(data));
				const source = ctx.createBufferSource();
				source.buffer = ctx.createBuffer(1, samples.length, rate);
				source.buffer.copyToChannel(samples, 0);
				source.connect(processor).connect(ctx.destination);
				source.start();
				const output = await ctx.startRendering();
				// The render thread queues MessagePort deliveries on the main event loop.
				await new Promise<void>((resolve) => setTimeout(resolve, 30));
				processor.port.close();
				if (output.getChannelData(0).some((x) => x !== 0))
					throw Error('Microphone leaked to output');
				if (events.shift() !== 'ready' || events.some((event) => event !== 'clap'))
					throw Error('Unexpected detector messages');
				return events.length;
			},
			{ data, rate }
		);
	}
	counts.set(page, observed);
});

Then(
	'the worklet reports the expected clap counts without passing microphone sound through',
	({ page }) => {
		expect(counts.get(page)).toEqual(expected);
	}
);

declare global {
	interface Window {
		pendingMic: { grant(): void; track: MediaStreamTrack; context: AudioContext };
		micFixture: {
			contexts: AudioContext[];
			tracks: MediaStreamTrack[];
			generate: () => void;
			claps: number;
			processor?: AudioWorkletNode;
			stale?: () => void;
		};
	}
}

Given('a microphone permission request is pending', async ({ page }) => {
	await page.addInitScript(() => {
		navigator.mediaDevices.getUserMedia = () =>
			new Promise<MediaStream>((resolve) => {
				const context = new AudioContext();
				const { stream } = context.createMediaStreamDestination();
				window.pendingMic = {
					context,
					track: stream.getAudioTracks()[0],
					grant: () => resolve(stream)
				};
			});
	});
	await page.goto('./?inputMode=clap');
	await page.getByTestId('play').click();
	await expect(page.getByTestId('play')).toBeDisabled();
});

When('I cancel before granting the microphone', async ({ page }) => {
	await page.getByRole('button', { name: 'Cancel' }).click();
	await page.evaluate(() => window.pendingMic.grant());
});

Then('the late microphone track is stopped without starting the game', async ({ page }) => {
	await expect.poll(() => page.evaluate(() => window.pendingMic.track.readyState)).toBe('ended');
	await expect(page.getByTestId('playfield')).toHaveCount(0);
	await expect(page.getByTestId('play')).toBeEnabled();
	await page.evaluate(() => window.pendingMic.context.close());
});

Given('I start Hop with a controlled microphone', async ({ page }) => {
	await page.addInitScript(() => {
		const mic: Window['micFixture'] = { contexts: [], tracks: [], claps: 0, generate: () => {} };
		window.micFixture = mic;
		window.AudioContext = class extends AudioContext {
			constructor(options?: AudioContextOptions) {
				super(options);
				mic.contexts.push(this);
			}
		};
		window.AudioWorkletNode = class extends AudioWorkletNode {
			constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
				super(ctx, name, options);
				mic.processor = this;
				this.port.addEventListener('message', ({ data }) => {
					if (data === 'clap') mic.claps++;
				});
			}
		};
		navigator.mediaDevices.getUserMedia = () => {
			const ctx = mic.contexts.at(-1)!;
			const destination = ctx.createMediaStreamDestination();
			// Keep the virtual microphone live and silent between pulses.
			const room = ctx.createConstantSource();
			room.offset.value = 0;
			room.connect(destination);
			room.start();
			mic.generate = () => {
				const burst = ctx.createBufferSource();
				burst.buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.038), ctx.sampleRate);
				const samples = burst.buffer.getChannelData(0);
				for (let i = 0; i < samples.length; i++)
					samples[i] = 0.8 * Math.sin(i * 0.45) * Math.exp(-i / (ctx.sampleRate * 0.013));
				burst.connect(destination);
				burst.start();
			};
			mic.tracks.push(...destination.stream.getAudioTracks());
			return Promise.resolve(destination.stream);
		};
	});
	await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
	await page.clock.pauseAt(new Date('2026-01-01T10:00:01Z'));
	await page.goto('./?inputMode=clap&seed=42');
	await page.getByTestId('play').click();
	await expect(page.getByTestId('playfield')).toBeVisible();
});

When('I use the keyboard and touch the clap playfield', async ({ page }) => {
	await page.keyboard.press('Space');
	await page.keyboard.press('ArrowUp');
	await page.getByTestId('playfield').tap();
});

Then('the dinosaur stays on the ground', async ({ page }) => {
	await page.clock.runFor(64);
	expect(Number(await page.getByTestId('playfield').getAttribute('data-height'))).toBe(0);
});

async function newClap(page: Page) {
	const before = await page.evaluate(() => {
		window.micFixture.generate();
		return window.micFixture.claps;
	});
	await expect.poll(() => page.evaluate(() => window.micFixture.claps)).toBe(before + 1);
	await page.clock.runFor(64);
}

When('the microphone plays a clap', async ({ page }) => newClap(page));
Then('a second clap in midair lifts the dinosaur above its normal jump', async ({ page }) => {
	const audioTime = () => page.evaluate(() => window.micFixture.contexts[0].currentTime);
	const rearmedAt = (await audioTime()) + 0.25;
	await page.clock.runFor(320);
	await expect.poll(audioTime).toBeGreaterThan(rearmedAt);
	await newClap(page);
	await page.clock.runFor(160);
	expect(Number(await page.getByTestId('playfield').getAttribute('data-height'))).toBeGreaterThan(
		120
	);
});
Then('the dinosaur jumps', async ({ page }) => {
	expect(Number(await page.getByTestId('playfield').getAttribute('data-height'))).toBeGreaterThan(
		0
	);
});

When('microphone capture is interrupted', async ({ page }) => {
	await page.evaluate(() => window.micFixture.tracks[0].dispatchEvent(new Event('mute')));
});
async function closed(page: Page) {
	await expect
		.poll(() =>
			page.evaluate(() => [
				window.micFixture.tracks[0].readyState,
				window.micFixture.contexts[0].state
			])
		)
		.toEqual(['ended', 'closed']);
}
Then('Hop pauses and releases its capture', async ({ page }) => {
	await expect(page.getByTestId('resume')).toBeVisible();
	await closed(page);
	const height = await page.getByTestId('playfield').getAttribute('data-height');
	await page.clock.runFor(2000);
	await expect(page.getByTestId('playfield')).toHaveAttribute('data-height', height!);
});
When('I resume microphone play', async ({ page }) => {
	await page.getByTestId('resume').click();
	await expect(page.getByTestId('resume')).toBeHidden();
});
Then('the recalibrated dinosaur can jump to a new clap', async ({ page }) => {
	await expect
		.poll(() => page.evaluate(() => window.micFixture.contexts.at(-1)!.currentTime))
		.toBeGreaterThan(0.65);
	await page.clock.runFor(850);
	await newClap(page);
	expect(Number(await page.getByTestId('playfield').getAttribute('data-height'))).toBeGreaterThan(
		0
	);
});
When('I advance to a clap-mode collision', async ({ page }) => {
	await page.evaluate(() => {
		const port = window.micFixture.processor!.port;
		const callback = port.onmessage!;
		window.micFixture.stale = () => {
			callback.call(port, new MessageEvent('message', { data: 'clap' }));
		};
	});
	await page.clock.runFor(6500);
	await expect(page.getByTestId('last-run')).toBeVisible();
});
Then('the microphone track and context are closed', async ({ page }) => closed(page));
When('I replay and deliver the old capture callback', async ({ page }) => {
	await page.getByTestId('play').click();
	await expect(page.getByTestId('playfield')).toBeVisible();
	await page.evaluate(() => window.micFixture.stale!());
});
