/** World units and seconds; the renderer never feeds geometry back into the simulation. */
export const STEP = 1 / 120;
const MAX_SPEED = 360;
const LEFT_FOOT = 94;

export interface Cactus {
	id: number;
	x: number;
	width: number;
	height: number;
	scored: boolean;
}

export class Runner {
	score = 0;
	height = 0;
	velocity = 0;
	distance = 0;
	finished = false;
	cacti: Cactus[] = [];
	private seed: number;
	private nextId = 1;

	constructor(seed = Math.random() * 0x100000000) {
		this.seed = seed >>> 0;
		this.add(650);
	}

	get speed() {
		return Math.min(MAX_SPEED, 235 + 4 * this.score);
	}

	private random() {
		this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
		return this.seed / 0x100000000;
	}

	private add(x: number) {
		this.cacti.push({
			id: this.nextId++,
			x,
			height: 26 + Math.floor(this.random() * 32),
			width: 20 + Math.floor(this.random() * 14),
			scored: false
		});
	}

	jump() {
		if (this.finished || this.velocity !== 0 || this.height !== 0) return false;
		this.velocity = 515;
		return true;
	}

	step() {
		if (this.finished) return;
		const travel = this.speed * STEP;
		this.distance += travel;
		this.height = Math.max(0, this.height + this.velocity * STEP - 580 * STEP * STEP);
		this.velocity = this.height === 0 ? 0 : this.velocity - 1160 * STEP;
		for (const cactus of this.cacti) cactus.x -= travel;

		// Feet/body and snout have different clearances. Ignore the slender tail.
		// At top speed the step covers just 3 units versus a minimum cactus width of 20.
		for (const { x, height, width } of this.cacti) {
			const right = x + width;
			if (
				(right > LEFT_FOOT && x < 126 && height > this.height + 3) ||
				(right > 120 && x < 143 && height > this.height + 35)
			) {
				this.finished = true;
				return;
			}
		}
		for (const cactus of this.cacti) {
			if (!cactus.scored && cactus.x + cactus.width <= LEFT_FOOT) {
				cactus.scored = true;
				this.score++;
			}
		}
		const last = this.cacti[this.cacti.length - 1];
		// At least 1.4 seconds between trailing and leading edges even at max speed;
		// a complete jump takes 0.89 seconds, leaving room to land and react.
		if (last.x < 860) this.add(last.x + last.width + MAX_SPEED * (1.4 + this.random() * 0.55));
		if (this.cacti[0].x < -60) this.cacti.shift();
	}
}

/** A fresh clock on each resume drops both fractional steps and hidden wall time. */
export function fixedClock(step: () => void) {
	let previous: number | undefined;
	let accumulated = 0;
	return (now: number) => {
		if (previous !== undefined) accumulated += Math.min(0.1, Math.max(0, (now - previous) / 1000));
		previous = now;
		while (accumulated + 1e-10 >= STEP) {
			step();
			accumulated -= STEP;
		}
	};
}
