// World units, not wall time: pausing, replaying and resuming follow the runner.
export const DAY_LENGTH = 9600;

export function desertLight(distance: number) {
	const angle = ((distance % DAY_LENGTH) / DAY_LENGTH) * Math.PI * 2;
	const altitude = Math.cos(angle);
	const fade = (value: number) => {
		const t = Math.min(1, Math.max(0, value));
		return t * t * (3 - 2 * t);
	};
	return {
		altitude,
		travel: Math.sin(angle),
		twilight: fade(1 - Math.abs(altitude) / 0.75),
		night: fade((0.2 - altitude) / 0.72)
	};
}
