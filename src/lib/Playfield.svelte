<script lang="ts">
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Runner, fixedClock } from './runner';
	import { desertScene, TILE } from './scenery';
	import run from './assets/dino-run.svg';
	import stride from './assets/dino-stride.svg';
	import leap from './assets/dino-jump.svg';

	interface Props {
		mode: 'tap' | 'clap';
		label: string;
		paused?: boolean;
		seed?: number;
		onscore: (score: number) => void;
		onfinish: (score: number) => void;
	}
	let { mode, label, paused = false, seed, onscore, onfinish }: Props = $props();
	const game = new Runner(untrack(() => seed));
	const scene = desertScene(untrack(() => seed));
	const uid = $props.id();
	const baseline = 234;
	let hidden = $state(typeof document !== 'undefined' && document.hidden);
	let elementWidth = $state(720);
	let elementHeight = $state(400);
	// Scale both axes equally and leave enough headroom for the full jump arc.
	const aspect = $derived(Math.max(1, elementWidth) / Math.max(1, elementHeight));
	const width = $derived(Math.max(460, Math.min(860, elementWidth), 266 * aspect));
	const height = $derived(width / aspect);
	const top = $derived(baseline - height * 0.78);
	function snapshot() {
		return {
			height: game.height,
			distance: game.distance,
			speed: game.speed,
			cacti: game.cacti.map((c) => ({ ...c }))
		};
	}
	let frame = $state.raw(snapshot());
	const drift = $derived(prefersReducedMotion.current ? 0 : frame.distance);
	const pose = $derived(
		frame.height > 0
			? leap
			: prefersReducedMotion.current || Math.floor(frame.distance / 34) % 2 === 0
				? run
				: stride
	);

	function active() {
		return !paused && !document.hidden && !game.finished;
	}
	export function clap() {
		return mode === 'clap' && active() && game.jump();
	}
	function pointer(event: PointerEvent) {
		if (mode === 'tap' && active() && event.isPrimary && event.button === 0) game.jump();
	}
	function key(event: KeyboardEvent) {
		if (mode !== 'tap' || !active() || (event.code !== 'Space' && event.code !== 'ArrowUp')) return;
		if (
			event.target instanceof Element &&
			event.target.closest('input,select,textarea,button,a,[contenteditable=true]')
		)
			return;
		event.preventDefault();
		if (!event.repeat) game.jump();
	}
	function runAnimation() {
		if (paused || hidden || document.hidden || game.finished) return;
		const advance = fixedClock(() => game.step());
		let handle = requestAnimationFrame(render);
		function render(now: number) {
			if (!active()) return;
			const before = game.score;
			advance(now);
			frame = snapshot();
			if (game.score !== before) onscore(game.score);
			if (game.finished) onfinish(game.score);
			else handle = requestAnimationFrame(render);
		}
		return () => cancelAnimationFrame(handle);
	}
	$effect(runAnimation);
</script>

<svelte:window onkeydown={key} />
<svelte:document onvisibilitychange={() => (hidden = document.hidden)} />

<div class="field" bind:clientWidth={elementWidth} bind:clientHeight={elementHeight}>
	<svg
		role="img"
		aria-label={label}
		data-testid="playfield"
		data-height={frame.height}
		data-speed={frame.speed}
		data-next-x={frame.cacti.find((c) => !c.scored)?.x}
		onpointerdown={pointer}
		viewBox={`0 ${top} ${width} ${height}`}
	>
		<defs>
			<linearGradient id="{uid}-sky" x2="0" y2="1" gradientUnits="objectBoundingBox">
				<stop stop-color="#95cedd" /><stop offset=".72" stop-color="#f8dfb4" /><stop
					offset="1"
					stop-color="#ffe8b8"
				/>
			</linearGradient>
			<pattern
				id="{uid}-ridge"
				patternUnits="userSpaceOnUse"
				width={TILE}
				height="150"
				x={(drift * 0.08) % TILE}
				y="65"
				viewBox={`0 0 ${TILE} 150`}
			>
				<path d={scene.ridge} fill="#d3ada0" />
			</pattern>
			<pattern
				id="{uid}-mesas"
				patternUnits="userSpaceOnUse"
				width={TILE}
				height="140"
				x={(drift * 0.22) % TILE}
				y="82"
				viewBox={`0 0 ${TILE} 140`}
			>
				{#each scene.mesas as mesa (mesa.silhouette)}
					<path d={mesa.silhouette} fill="#d79570" /><path d={mesa.face} fill="#bd805f" /><path
						d={mesa.ledge}
						fill="#e8b18a"
					/>
				{/each}
			</pattern>
		</defs>
		<rect {width} y={top} height={234 - top} fill={`url(#${uid}-sky)`} />
		<circle cx={width * scene.sun} cy={top + (200 - top) * 0.35} r="19" fill="#fff2cc" />
		<rect {width} y="65" height="150" fill={`url(#${uid}-ridge)`} />
		<rect {width} y="82" height="140" fill={`url(#${uid}-mesas)`} />
		<path
			d={`M0 212 Q${width * 0.24} 207 ${width * 0.5} 214 T${width} 211 V266 H0Z`}
			fill="#f4cc88"
		/>
		<rect y={baseline} {width} {height} fill="#e4b374" />
		<path d={`M0 ${baseline} H${width}`} stroke="#aa7847" stroke-width="2" />
		{#each [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as i (i)}
			<path
				transform={`translate(${i * 89 - (prefersReducedMotion.current ? 0 : frame.distance % 89)},0)`}
				d="M4 245h8m22 10h3m17-15h13"
				fill="none"
				stroke="#c5945c"
				stroke-width="2"
				stroke-linecap="round"
			/>
		{/each}
		<ellipse
			cx="109"
			cy={baseline + 1}
			rx={Math.max(12, 30 - frame.height * 0.12)}
			ry="3"
			fill="#906c46"
			opacity=".42"
		/>
		{#each frame.cacti as c (c.id)}
			<g transform={`translate(${c.x},${baseline}) scale(${c.width / 32},${c.height / 54})`}>
				<ellipse cx="16" cy="1" rx="20" ry="3" fill="#906c46" opacity=".32" />
				<path
					d="M12 0v-19C4-19 1-23 1-30v-7q3-5 6 0v7q0 5 5 5v-23q0-5 5-5t5 5v14q4 0 4-5v-5q3-5 6 0v6q0 10-10 11V0Z"
					fill="#36724e"
					stroke="#244f3c"
					stroke-width="2"
					stroke-linejoin="round"
				/>
				<path
					d="M16-4v-42M5-34v4m24-11v3"
					fill="none"
					stroke="#9cbd73"
					stroke-width="2"
					stroke-linecap="round"
				/>
			</g>
		{/each}
		<image href={pose} x="46" y={baseline - 69 - frame.height} width="99" height="69" />
	</svg>
</div>

<style>
	.field {
		overflow: hidden;
		height: 100%;
		background: #ffe5af;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		user-select: none;
	}
</style>
