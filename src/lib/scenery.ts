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
	const mesas = Array.from({ length: 5 }, (_, i) => {
		const x = i * 192 + between(2, 12);
		const y = between(5, 68);
		const cap = between(28, 82);
		return {
			x,
			y,
			silhouette: `M0 ${140 - y} l22 -35 L34 33 l8 -5 3 -22 4 -6 h${cap} l5 7 -2 13 7 5 5 39 16 19 L178 ${140 - y}Z`,
			face: `M${49 + cap} 0 l5 7 -2 13 7 5 5 39 16 19 L178 ${140 - y} H${34 + cap} l13 -38 -6 -20 4 -27 -5 -18Z`,
			ledge: `M45 6 l4 -6 h${cap} l5 7 -17 -2 -8 3Z M37 31 l5 -3 28 1 -12 4Z`,
			strata: `M32 42 l18 -3 16 2 -6 3Z M25 74 l29 -6 25 2 -9 3Z`
		};
	});
	const clouds = Array.from({ length: 4 }, (_, i) => ({
		x: i * 240 + between(4, 74),
		y: between(8, 50),
		scale: between(62, 128) / 100
	}));
	return { ridge: ridge + ` V150 H0Z`, mesas, clouds, sun: 0.45 + random() * 0.42 };
}
