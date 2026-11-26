import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { fixture } from '../tests/fixtures/pcm.ts';

const code = await readFile(new URL('../static/audio/clap-worklet.js', import.meta.url), 'utf8');
for (const rate of [44100, 48000]) {
	for (const [kind, count] of Object.entries({
		silence: 0,
		ring: 1,
		pair: 2,
		tone: 1,
		soft: 1,
		noisy: 1,
		cooldown: 1
	})) {
		test(`${kind} at ${rate} Hz`, () => {
			const events = [];
			const pcm = fixture(rate, kind);
			let processor;
			runInNewContext(code, {
				sampleRate: rate,
				AudioWorkletProcessor: class {
					port = { postMessage: (event) => events.push(event) };
				},
				registerProcessor(name, Processor) {
					assert.equal(name, 'hop-clap');
					processor = new Processor();
				}
			});
			for (let i = 0; i < pcm.length; i += 128) processor.process([[pcm.subarray(i, i + 128)]]);
			assert.deepEqual(events, ['ready', ...Array(count).fill('clap')]);
		});
	}
}
