/** Fixed noise seed, no wall-clock or native randomness. Onsets deliberately split windows. */
export function fixture(rate: number, kind: string): Float32Array<ArrayBuffer> {
	let seed = 19451;
	const noise = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 2147483648 - 1;
	};
	const samples = new Float32Array(rate * 2);
	for (let i = 0; i < samples.length; i++) {
		const t = i / rate;
		const age = t - 0.611;
		let value = 0;
		if (kind !== 'silence') value = noise() * (kind === 'noisy' ? 0.036 : 0.003);
		if (kind === 'tone' && age >= 0) value += 0.35 * Math.sin(2 * Math.PI * 1000 * age);
		else if (kind !== 'silence' && kind !== 'tone') {
			const pulse = (s: number, strength: number, decay = 0.018) =>
				s >= 0 ? strength * Math.exp(-s / decay) : 0;
			let amplitude = pulse(age, kind === 'soft' ? 0.095 : 0.82);
			if (kind === 'ring')
				amplitude += pulse(age - 0.06, 0.32, 0.13) + pulse(age - 0.14, 0.18, 0.06);
			if (kind === 'pair') amplitude += pulse(age - 0.56, 0.6);
			if (kind === 'cooldown') amplitude += pulse(age - 0.14, 0.6);
			value += noise() * amplitude;
		}
		samples[i] = value;
	}
	return samples;
}
