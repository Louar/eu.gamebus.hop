import assert from 'node:assert/strict';
import test from 'node:test';
import { connectHost, rankStandings, resolveMode, waveInstant } from '../src/lib/host.ts';

test('a valid host setting locks; null is absent; unsupported settings fall through', () => {
	assert.deepEqual(resolveMode('tap', 'clap', 'clap'), {
		mode: 'tap',
		locked: true,
		invalidMode: false
	});
	assert.deepEqual(resolveMode('bad', 'clap', 'tap'), {
		mode: 'clap',
		locked: true,
		invalidMode: true
	});
	assert.deepEqual(resolveMode(null, undefined, null), {
		mode: 'tap',
		locked: false,
		invalidMode: false
	});
	assert.deepEqual(resolveMode(null, null, 'clap', 'tap'), {
		mode: 'tap',
		locked: false,
		invalidMode: false
	});
	assert.deepEqual(resolveMode(undefined, null, 'bad'), {
		mode: 'tap',
		locked: false,
		invalidMode: true
	});
});

test('wave end requires a real zoned date and can be cleared', () => {
	assert.equal(waveInstant('2026-12-07T00:00:00+01:00'), Date.UTC(2026, 11, 6, 23));
	for (const value of [null, {}, '2026-02-29T00:00:00Z', '2026-12-07', '2026-12-07T00:00:00'])
		assert.equal(waveInstant(value), null);
});

test('left join uses the eligible membership ID, maximum in this wave, and competition ranks', () => {
	const roster = ['Sam', 'Noor', 'Bo', 'Alex', 'Noor'].map((firstName, i) => ({
		firstName,
		id: i + 1
	}));
	const runs = [
		[1, 4, 'W'],
		[1, 9, 'W'],
		[1, 6, 'W'],
		[2, 9, 'W'],
		[3, 0, 'W'],
		[5, 9, 'W'],
		[99, 100, 'W'],
		[4, 40, 'Z']
	].map(([participantId, obstacleCount, waveId]) => ({ participantId, obstacleCount, waveId }));
	const standings = rankStandings({ roster, scores: { waveId: 'W', runs } });
	assert.deepEqual(
		standings.map(({ participantId, bestScore, rank }) => [participantId, bestScore, rank]),
		[
			['2', 9, 1],
			['5', 9, 1],
			['1', 9, 1],
			['3', 0, 4],
			['4', null, null]
		]
	);
	assert.deepEqual(rankStandings({ rows: standings }), standings);
	assert.deepEqual(
		rankStandings({ roster, runs: [] }).map((x) => x.rank),
		[null, null, null, null, null]
	);
	assert.deepEqual(rankStandings({ rows: [] }), []);
	assert.equal(rankStandings(undefined), null);
});

test('only the pinned parent can initialize or settle distinct collision receipts', async (t) => {
	const writes = [],
		timers = new Map(),
		changes = [];
	let receive;
	let timerId = 0;
	const origin = 'https://core.test.gamebus.eu';
	const parent = { postMessage: (message, target) => writes.push({ message, target }) };
	const fakeWindow = {
		parent,
		location: { href: 'https://hop.example/?inputMode=clap' },
		addEventListener: (_, cb) => (receive = cb),
		removeEventListener: () => (receive = null),
		setInterval: (cb) => {
			timers.set(++timerId, cb);
			return timerId;
		},
		clearInterval: (id) => timers.delete(id),
		setTimeout: (cb) => {
			timers.set(++timerId, cb);
			return timerId;
		},
		clearTimeout: (id) => timers.delete(id)
	};
	Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true });
	t.after(() => delete globalThis.window);
	const host = connectHost(
		(s) => changes.push(s),
		'http://localhost:5173, https://*.gamebus.eu, https://other.example'
	);
	const send = (data, sender = origin, source = parent) =>
		receive({ data, origin: sender, source });
	const config = { type: 'INPUT_COLLECTIONS', data: { hop: { settings: { inputMode: 'tap' } } } };
	assert.deepEqual(writes.shift(), { message: { type: 'IFRAME_READY' }, target: '*' });
	send(config, origin, {});
	send(config, 'https://bad.example');
	for (const sender of [
		'https://gamebus.eu',
		'https://notgamebus.eu',
		'https://gamebus.eu.example',
		'http://core.gamebus.eu',
		'https://core.gamebus.eu:8443',
		'http://localhost:5174'
	])
		send(config, sender);
	assert.equal(changes.at(-1).ready, false);
	[...timers.values()][0]();
	assert.deepEqual(writes.shift(), { message: { type: 'IFRAME_READY' }, target: '*' });
	send({
		type: 'INPUT_COLLECTIONS',
		data: {
			hopGameInput: {
				members: [{ id: 'm', firstName: 'Sam' }],
				scores: [
					{ participantId: 'b', bestScore: 0 },
					{ participantId: 'a', bestScore: 9 }
				]
			}
		}
	});
	assert.equal(timers.size, 0);
	assert.deepEqual(
		changes.at(-1).standings.map((row) => [row.anonymousNumber, row.rank, row.bestScore]),
		[
			[1, 1, 9],
			[2, 2, 0]
		]
	);
	send(config);
	assert.equal(changes.at(-1).ready, true);
	send(
		{ type: 'TASK', data: { configuration: { inputMode: 'clap' } } },
		'https://other.gamebus.eu'
	);
	send({ type: 'TASK', data: { configuration: { inputMode: 'clap' } } }, 'https://other.example');
	assert.equal(changes.at(-1).mode, 'tap');
	send({ type: 'TASK', data: { configuration: { inputMode: 'clap' } } });
	send(config);
	assert.equal(changes.at(-1).mode, 'clap');
	const run = host.beginRun(0);
	const one = run.finish(0, 1000);
	assert.equal(await run.finish(8, 1100), null);
	const two = host.beginRun(1000).finish(9, 2000);
	assert.equal(writes.length, 2);
	assert.equal(writes[0].target, origin);
	assert.deepEqual(writes[0].message.data, {
		template: 'showcase-run',
		start: new Date(0).toISOString(),
		end: new Date(1000).toISOString(),
		properties: [{ template: 'obstacleCount', obj: { value: 0 } }]
	});
	const reply = (i) => ({
		type: 'ACTIVITY_RESULT',
		requestId: writes[i].message.requestId,
		data: { operation: 'create', success: true, id: `id-${i}` }
	});
	send(reply(0), origin, {});
	send(reply(1), 'https://other.example');
	assert.equal(timers.size, 2);
	send(reply(1));
	assert.equal(await two, 'id-1');
	assert.equal(timers.size, 1);
	send(reply(0));
	assert.equal(await one, 'id-0');
	assert.equal(timers.size, 0);
	const timeout = host.beginRun().finish(2);
	[...timers.values()][0]();
	send(reply(2));
	assert.equal(await timeout, null);
	const rejected = host.beginRun().finish(1);
	send({ ...reply(3), data: { operation: 'create', success: false } });
	assert.equal(await rejected, null);
	const pending = host.beginRun().finish(3);
	host.destroy();
	assert.equal(await pending, null);
	assert.equal(timers.size, 0);
	assert.equal(writes.length, 5);
});
