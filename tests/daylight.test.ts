import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY_LENGTH, desertLight } from '../src/lib/daylight.ts';

await test('the sun sets, night peaks, and daylight returns along the trail', () => {
	const noon = desertLight(0);
	const dusk = desertLight(DAY_LENGTH / 4);
	const midnight = desertLight(DAY_LENGTH / 2);
	const dawn = desertLight((3 * DAY_LENGTH) / 4);
	assert.equal(noon.night, 0);
	assert.equal(midnight.night, 1);
	assert.equal(midnight.altitude, -1);
	assert.ok(dusk.twilight > 0.99 && dawn.twilight > 0.99);
	assert.ok(dusk.travel > 0 && dawn.travel < 0);
	assert.deepEqual(desertLight(DAY_LENGTH), noon);
});

await test('each orbit repeats even far into a run, without a jump at the boundary', () => {
	for (const d of [0, 1, 1270, DAY_LENGTH - 1]) {
		assert.deepEqual(desertLight(d), desertLight(d + 500_000 * DAY_LENGTH));
	}
	const before = desertLight(DAY_LENGTH - 0.01);
	const after = desertLight(0.01);
	assert.ok(Math.abs(before.travel - after.travel) < 0.0001);
	assert.ok(Math.abs(before.altitude - after.altitude) < 0.0001);
});
