/** World units and seconds; the renderer never feeds geometry back into the simulation. */
export const STEP = 1 / 120;
const MAX_SPEED = 400;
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
	private ticks = 0;
	private jumpsUsed = 0;

	private get difficulty() {
		return Math.min(1, (this.ticks * STEP) / 90);
	}

	constructor(seed = Math.random() * 0x100000000) {
		this.seed = seed >>> 0;
		this.add(650);
	}

	get speed() {
		return 235 + (MAX_SPEED - 235) * this.difficulty;
	}

	private random() {
		this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
		return this.seed / 0x100000000;
	}

	private add(x: number, giant = false) {
		const cactus = {
			id: this.nextId++,
			x,
			// A single jump peaks at 114 units; even the shortest giant needs a boost.
			height: (giant ? 138 : 26) + Math.floor(this.random() * 32),
			width: (giant ? 35 : 20) + Math.floor(this.random() * 14),
			scored: false
		};
		this.cacti.push(cactus);
		return cactus;
	}

	jump() {
		if (this.finished || this.jumpsUsed >= 2) return false;
		this.jumpsUsed++;
		this.velocity = 515;
		return true;
	}

	step() {
		if (this.finished) return;
		const travel = this.speed * STEP;
		this.ticks++;
		this.distance += travel;
		this.height = Math.max(0, this.height + this.velocity * STEP - 580 * STEP * STEP);
		this.velocity = this.height === 0 ? 0 : this.velocity - 1160 * STEP;
		if (this.height === 0) this.jumpsUsed = 0;
		for (const cactus of this.cacti) cactus.x -= travel;

		// Feet/body and snout have different clearances. Ignore the slender tail.
		// Even at top speed a step covers less than 4 units; the narrowest cactus is 20.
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
		if (last.x < 860) {
			// Late runs mix short gaps with occasional breathing room. At maximum speed
			// the shortest gap is 1.25s, longer than a full 0.89s jump plus clap recovery.
			const close = this.random() < 0.72 * this.difficulty;
			const gap = close
				? 1.25 + this.random() * 0.12
				: 1.8 - 0.25 * this.difficulty + this.random() * 0.48;
			const challenge = this.ticks * STEP >= 12 && this.random() < 0.2 + 0.35 * this.difficulty;
			const giant = challenge && this.random() < 0.5;
			// Reserve a longer approach for a double jump, even after the previous group.
			const first = this.add(
				last.x + last.width + MAX_SPEED * (challenge ? Math.max(gap, 1.75) : gap),
				giant
			);
			if (challenge && !giant) {
				// Two short cacti in one crossing, each with its own hitbox and point.
				this.add(first.x + first.width + 32 + Math.floor(this.random() * 24));
			}
		}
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
