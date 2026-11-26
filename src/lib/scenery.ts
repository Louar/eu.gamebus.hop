/** A seamless SVG tile per layer. Geometry is generated once, never in the animation loop. */
export const TILE = 960;

export function desertScene(seed = Math.random() * 0x100000000) {
	let state = (seed ^ 0x85ebca6b) >>> 0;
	const random = () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 0x100000000;
	};
	const between = (lo: number, hi: number) => Math.round(lo + (hi - lo) * random());
	let ridge = 'M0 65';
	for (let x = 0; x < TILE; x += 120) {
		ridge += ` Q${x + 60} ${between(-30, 60)} ${x + 120} ${x + 120 === TILE ? 65 : between(36, 72)}`;
	}
	const mesas = Array.from({ length: 6 }, (_, i) => {
		const x = i * 160 + between(0, 15),
			y = between(24, 75),
			w = between(40, 74);
		return {
			silhouette: `M${x} 135 l25 -24 L${x + 40} ${y + 12} l6 -12 h${w} l5 12 6 46 19 28 V140 H${x}Z`,
			face: `M${x + 46 + w} ${y} l5 12 6 46 19 28 V140 h-40 l9 -50 -6 -34Z`,
			ledge: `M${x + 42} ${y + 13} h${w - 8} l-4 4 h-${w - 32}Z`
		};
	});
	return { ridge: ridge + ` V150 H0Z`, mesas, sun: 0.2 + random() * 0.6 };
}
