import assert from 'node:assert/strict';
import test from 'node:test';
import { fixedClock, Runner, STEP } from '../src/lib/runner.ts';
import { desertScene } from '../src/lib/scenery.ts';

await test('seeds reproduce obstacles, and a first collision freezes zero', () => {
	const game = new Runner(42);
	const original = new Runner(42);
	assert.deepEqual(game, original);
	for (let i = 0; i < 180; i++) game.step();
	assert.ok(game.speed > original.speed && game.score === 0, 'difficulty increases before scoring');
	assert.equal(game.finished, false, 'at least 1.5 s to react');
	for (let i = 0; i < 200; i++) game.step();
	assert.equal(game.finished, true);
	const { distance } = game;
	assert.equal(game.jump(), false);
	game.step();
	assert.equal(game.score, 0);
	assert.equal(game.distance, distance);
	assert.deepEqual(new Runner(42), original);
});

await test('runs start at mid-curve speed with tall cacti and pairs available immediately', () => {
	let giants = 0;
	let pairs = 0;
	let shortGaps = 0;
	for (let seed = 1; seed <= 100; seed++) {
		const game = new Runner(seed);
		assert.equal(game.speed, 317.5);
		assert.ok(game.cacti[0].height < 120, 'the first cactus remains a normal jump');
		game.step();
		const [first, second] = game.cacti;
		if (second.height > 120) giants++;
		if (game.cacti.length === 3) pairs++;
		if (second.x - first.x - first.width < 550) shortGaps++;
	}
	assert.ok(giants > 0, 'giants can spawn without a grace period');
	assert.ok(pairs > 0, 'pairs can spawn without a grace period');
	assert.ok(shortGaps > 0, 'short gaps are available from the start');
});

await test('the opening ramp reaches its time-based cap in 7.5 active seconds', () => {
	const game = new Runner(42);
	assert.equal(game.speed, 317.5);
	for (const speed of [345, 372.5, 400, 400]) {
		for (let i = 0; i < 2.5 / STEP; i++) {
			game.cacti[0].x = 10000;
			game.step();
		}
		assert.equal(game.finished, false);
		assert.equal(game.speed, speed);
	}
});

await test('scores 30 and 50 increase speed and obstacle density beyond the opening cap', () => {
	const sample = (score: number, expectedSpeed: number) => {
		let obstacles = 0;
		let seconds = 0;
		for (let seed = 1; seed <= 200; seed++) {
			const game = new Runner(seed);
			game.cacti[0].x = 10000;
			for (let i = 0; i < 7.5 / STEP; i++) game.step();
			game.score = score;
			game.cacti[0].x = 650;
			game.step();
			assert.equal(game.speed, expectedSpeed);
			obstacles += game.cacti.length - 1;
			seconds += (game.cacti.at(-1)!.x - game.cacti[0].x) / game.speed;
		}
		return obstacles / seconds;
	};
	const opening = sample(0, 400);
	const hard = sample(30, 520);
	const expert = sample(50, 600);
	assert.ok(hard > opening * 1.2, 'score 30 adds at least 20% more obstacles per second');
	assert.ok(expert > hard * 1.15, 'score 50 adds at least 15% more obstacles per second');
	assert.equal(sample(70, 600), expert, 'difficulty stays capped after score 50');
});

await test('short and tall cacti are clearable through max speed, counted once by identity', () => {
	for (const seed of [12345678, ...Array.from({ length: 100 }, (_, i) => i + 1)]) {
		verifyClearance(seed);
	}
});

function verifyClearance(seed: number) {
	const game = new Runner(seed);
	const cleared = new Set<number>();
	const heights = new Set<number>();
	let boostAt = -1,
		pairs = 0;
	for (let i = 0; i < 50000 && !game.finished; i++) {
		const target = game.cacti.find((cactus) => !cactus.scored)!;
		const next = game.cacti.find((c) => c.id === target.id + 1);
		const pair = next && next.x - target.x - target.width < 60;
		const giant = target.height > 120;
		if (
			i < 18000 &&
			game.height === 0 &&
			target.x < 120 + game.speed * (giant ? 0.64 : pair ? 0.27 : 0.33) &&
			target.x > 145
		) {
			game.jump();
			if (pair) pairs++;
			if (giant) boostAt = i + 42; // 350 ms between distinct claps
		}
		if (i === boostAt) assert.ok(game.jump());
		game.step();
		if (target.scored) {
			cleared.add(target.id);
			heights.add(target.height);
		}
		assert.equal(game.score, cleared.size);
	}
	assert.equal(game.finished, true);
	assert.ok(game.score > 60 && pairs > 0, `seed ${seed} reached score ${game.score}`);
	assert.equal(game.speed, 600);
	assert.ok(Math.min(...heights) <= 28 && Math.max(...heights) >= 190);
}

await test('scenery is repeatable for a seed and varies between seeds', () => {
	assert.deepEqual(desertScene(9), desertScene(9));
	assert.notDeepEqual(desertScene(9).mesas, desertScene(10).mesas);
});

await test('one midair boost reverses descent; landing restores both jumps', () => {
	const game = new Runner(3);
	assert.ok(game.jump());
	while (game.velocity > 0) game.step();
	const apex = game.height;
	assert.ok(game.jump());
	game.step();
	assert.ok(game.height > apex);
	do {
		assert.equal(game.jump(), false);
		game.step();
	} while (game.height > 0);
	game.step();
	assert.equal(game.height, 0);
	assert.ok(game.jump());
	game.step();
	assert.ok(game.jump());
});

await test('resolving a collision wins over a trailing-edge score on the same tick', () => {
	const game = new Runner(42);
	game.cacti = [
		{ id: 1, x: 75, width: 20, height: 26, scored: false },
		{ id: 2, x: 125, width: 20, height: 57, scored: false }
	];
	game.step();
	assert.equal(game.finished, true);
	assert.equal(game.score, 0);
});

await test('fixed-step timing agrees at 30 and 144 Hz and ignores time spent paused', () => {
	const simulate = (hz: number) => {
		const game = new Runner(7);
		const advance = fixedClock(() => game.step());
		for (let i = 0; i <= hz; i++) advance((1000 * i) / hz);
		const before = game.distance;
		const resume = fixedClock(() => game.step());
		resume(60000);
		assert.equal(game.distance, before);
		resume(60025);
		assert.ok(game.distance > before);
		return game;
	};
	assert.deepEqual(simulate(30), simulate(144));
});
