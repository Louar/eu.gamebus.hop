/** A seamless SVG tile per layer. Geometry is generated once, never in the animation loop. */
export const TILE = 960;

type Point = [number, number];

// Skylines run left to right in a 100 x 100 box; horizontal shelves catch the light.
const profiles: Point[][] = [
	// Broad caprock with a broken shoulder.
	[
		[0, 100],
		[9, 75],
		[18, 64],
		[22, 32],
		[30, 32],
		[33, 8],
		[37, 4],
		[69, 4],
		[73, 10],
		[74, 26],
		[80, 30],
		[84, 65],
		[91, 78],
		[100, 100]
	],
	// Twin chimneys separated by a deep notch.
	[
		[0, 100],
		[15, 74],
		[24, 66],
		[28, 18],
		[32, 14],
		[41, 14],
		[44, 22],
		[46, 56],
		[55, 58],
		[58, 8],
		[62, 4],
		[70, 4],
		[73, 13],
		[77, 61],
		[84, 69],
		[100, 100]
	],
	// A descending staircase of sandstone benches.
	[
		[0, 100],
		[12, 68],
		[21, 58],
		[25, 12],
		[29, 8],
		[46, 8],
		[49, 27],
		[62, 27],
		[66, 44],
		[77, 44],
		[81, 62],
		[88, 65],
		[100, 100]
	],
	// A narrow spire on a sloping plinth.
	[
		[0, 100],
		[11, 77],
		[28, 61],
		[39, 61],
		[43, 37],
		[47, 34],
		[51, 6],
		[55, 0],
		[59, 7],
		[61, 29],
		[65, 33],
		[69, 57],
		[81, 66],
		[100, 100]
	],
	// A castellated wall with a low saddle.
	[
		[0, 100],
		[8, 78],
		[15, 69],
		[19, 27],
		[25, 22],
		[36, 22],
		[40, 39],
		[54, 42],
		[58, 14],
		[63, 10],
		[79, 10],
		[82, 17],
		[85, 58],
		[91, 68],
		[100, 100]
	]
];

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
	const remaining = [...profiles];
	const slot = TILE / profiles.length;
	const mesas = profiles.map((_, i) => {
		const [profile] = remaining.splice(Math.floor(random() * remaining.length), 1);
		const width = between(122, slot - 4);
		const x = i * slot + between(1, slot - width - 1);
		const y = between(4, 52);
		const height = 140 - y;
		const polygon = (points: Point[]) =>
			'M' +
			points
				.map(([u, v]) => `${Math.round((u * width) / 100)} ${Math.round((v * height) / 100)}`)
				.join(' L') +
			'Z';
		let face = '',
			ledge = '',
			strata = '';
		for (let j = 1; j < profile.length; j++) {
			const [a, b] = profile[j - 1];
			const [c, d] = profile[j];
			// Right-facing drops cast long facets. Keep each within its own strip of cliff.
			if (d - b > 5) {
				face += polygon([
					[a, b],
					[c, d],
					[c, Math.min(100, d + 22)],
					[a + (c - a) * 0.35, Math.min(100, d + 12)],
					[a, b + 4]
				]);
			} else if (b === d) {
				ledge += polygon([
					[a, b],
					[c, d],
					[c - 1, d + 2],
					[a + (c - a) * 0.35, b + 4],
					[a, b + 2]
				]);
				const band = b + between(10, 16);
				strata += polygon([
					[a, band],
					[c, band + 1],
					[c - 2, band + 3],
					[a + 1, band + 4]
				]);
			}
		}
		return {
			x,
			y,
			silhouette: polygon(profile),
			face,
			ledge,
			strata
		};
	});
	const clouds = Array.from({ length: 4 }, (_, i) => ({
		x: i * 240 + between(4, 74),
		y: between(8, 50),
		scale: between(62, 128) / 100
	}));
	return { ridge: ridge + ` V150 H0Z`, mesas, clouds, sun: 0.45 + random() * 0.42 };
}
