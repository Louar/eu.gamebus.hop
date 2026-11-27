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
	const width = $derived(Math.max(460, Math.min(860, elementWidth), 400 * aspect));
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
	const sunY = $derived(top + (130 - top) * 0.55);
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
				<stop stop-color="#eaa19b" /><stop offset=".48" stop-color="#ffc68c" /><stop
					offset="1"
					stop-color="#ffe8af"
				/>
			</linearGradient>
			<radialGradient id="{uid}-glow">
				<stop stop-color="#fff2aa" stop-opacity=".85" /><stop
					offset="1"
					stop-color="#fff2aa"
					stop-opacity="0"
				/>
			</radialGradient>
			<linearGradient id="{uid}-sand" x2="0" y2="1">
				<stop stop-color="#ffd391" /><stop offset=".35" stop-color="#eab071" /><stop
					offset="1"
					stop-color="#ca875d"
				/>
			</linearGradient>
			<pattern
				id="{uid}-clouds"
				patternUnits="userSpaceOnUse"
				width={TILE}
				height="82"
				x={(drift * 0.04) % TILE}
				y={sunY - 46}
				viewBox={`0 0 ${TILE} 82`}
			>
				{#each scene.clouds as cloud (cloud.x)}
					<g transform={`translate(${cloud.x} ${cloud.y}) scale(${cloud.scale})`}>
						<path
							d="M0 12 Q13 9 27 9 Q34 1 47 5 Q59 -5 74 5 Q85 3 96 10 L119 13 Q71 18 39 14Z"
							fill="#fff0cc"
						/>
						<path
							d="M18 13 Q47 10 58 12 T111 13 Q84 18 49 15Z M63 20 q12 -3 26 0Z"
							fill="#e8b2a1"
						/>
					</g>
				{/each}
			</pattern>
			<pattern
				id="{uid}-ridge"
				patternUnits="userSpaceOnUse"
				width={TILE}
				height="150"
				x={(drift * 0.08) % TILE}
				y="65"
				viewBox={`0 0 ${TILE} 150`}
			>
				<path d={scene.ridge} fill="#d9a39a" />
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
				{#each scene.mesas as mesa (mesa.x)}
					<g transform={`translate(${mesa.x} ${mesa.y})`}>
						<path d={mesa.silhouette} fill="#d98965" /><path d={mesa.face} fill="#b76b58" />
						<path d={mesa.strata} fill="#c57a5c" /><path d={mesa.ledge} fill="#f1af7c" />
					</g>
				{/each}
			</pattern>
			<pattern
				id="{uid}-dunes"
				patternUnits="userSpaceOnUse"
				x={-((drift * 0.38) % 640)}
				y="182"
				width="640"
				height="54"
				viewBox="0 0 640 54"
			>
				<path
					d="M0 24 C67 24 97 3 158 7 S287 36 360 24 S466 0 522 11 S596 24 640 24 V54 H0Z"
					fill="#edaf76"
				/>
				<path
					d="M130 7 Q173 5 218 19 T310 30 Q221 35 179 18Z M470 7 Q503 4 546 15 L588 24 Q523 23 470 7Z"
					fill="#db9466"
				/>
				<path
					d="M0 39 C86 39 120 48 188 39 S295 18 363 27 S468 47 536 42 S615 39 640 39 V54 H0Z"
					fill="#f7c586"
				/>
			</pattern>
			<pattern
				id="{uid}-trail"
				patternUnits="userSpaceOnUse"
				x={-(drift % 208)}
				y={baseline}
				width="208"
				height="50"
				viewBox="0 0 208 50"
			>
				<path
					d="M3 8 q15 -3 34 -1 l-8 2Z M78 31 l9 -3 6 2 -4 2Z M154 16 l6 -4 5 3Z"
					fill="#bb8059"
				/>
				<path
					d="M43 20 h11 m65 -12 h17 m39 31 h21"
					stroke="#ffe0a1"
					stroke-width="2"
					stroke-linecap="round"
				/>
			</pattern>
		</defs>
		<rect {width} y={top} height={234 - top} fill={`url(#${uid}-sky)`} />
		<circle cx={width * scene.sun} cy={sunY} r="98" fill={`url(#${uid}-glow)`} />
		<circle cx={width * scene.sun} cy={sunY} r="29" fill="#fff3c2" />
		<rect {width} y={sunY - 46} height="82" fill={`url(#${uid}-clouds)`} opacity=".79" />
		<rect {width} y="65" height="150" fill={`url(#${uid}-ridge)`} />
		<rect {width} y="82" height="140" fill={`url(#${uid}-mesas)`} />
		<rect {width} y="182" height="54" fill={`url(#${uid}-dunes)`} />
		<rect y={baseline} {width} height={height * 0.22} fill={`url(#${uid}-sand)`} />
		<rect y={baseline} {width} height={height * 0.22} fill={`url(#${uid}-trail)`} opacity=".65" />
		<path d={`M0 ${baseline} H${width}`} stroke="#a86b4d" stroke-width="2" />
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
					fill="#32887c"
					stroke="#205651"
					stroke-width="2"
					stroke-linejoin="round"
				/>
				<path
					d="M16-4v-42M5-34v4m24-11v3"
					fill="none"
					stroke="#a2c9a0"
					stroke-width="2"
					stroke-linecap="round"
				/>
				<path d="M22 -33 l-2 2 V-2 h-2 v-44 l2 3 v12Z" fill="#256b65" />
				<path d="M11 -48 q-4 -8 2 -5 q1 -6 4 0 q5 -4 4 1 q-2 6 -10 4Z" fill="#db605d" />
				<circle cx="15" cy="-51" r="2" fill="#ffcf73" />
			</g>
		{/each}
		{#if !prefersReducedMotion.current && frame.height === 0 && drift > 0}
			{#each [0, 13, 26, 39] as offset (offset)}
				{@const age = ((drift + offset) % 52) / 52}
				<ellipse
					cx={94 - age * 54}
					cy={baseline - 2 - age * (7 + offset * 0.12)}
					rx={1.5 + age * 5}
					ry={1 + age * 2}
					fill="#fce1ad"
					opacity={(1 - age) * 0.85}
				/>
			{/each}
		{/if}
		<image href={pose} x="46" y={baseline - 69 - frame.height} width="99" height="69" />
	</svg>
</div>

<style>
	.field {
		overflow: hidden;
		height: 100%;
		background: #ffc68c;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		user-select: none;
	}
</style>
