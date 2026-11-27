<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale, overwriteGetLocale, setLocale } from '#lib/paraglide/runtime.js';
	import { connectHost, type HostState, type InputMode } from '#lib/host.js';
	import { startClapCapture, type AudioIssue } from '#lib/audio.js';
	import Playfield from '#lib/Playfield.svelte';
	import Standings from '#lib/Standings.svelte';
	import desert from '#lib/assets/canyon-postcard.svg';
	import dino from '#lib/assets/dino-run.svg';

	let host = $state<HostState>({
		ready: false,
		locked: false,
		mode: 'tap',
		invalidMode: false,
		waveEnd: null,
		standings: null
	});
	let bridge: ReturnType<typeof connectHost>;
	let run: ReturnType<typeof bridge.beginRun> | undefined;
	let capture: ReturnType<typeof startClapCapture> | undefined;
	let phase = $state<'menu' | 'setup' | 'playing' | 'paused' | 'resuming'>('menu');
	let runMode = $state<InputMode>('tap'),
		score = $state(0),
		last = $state<number | null>(null);
	let issue = $state<AudioIssue | null>(null),
		locale = $state<'en' | 'nl'>('en');
	let seed = $state<number>(),
		field = $state<{ clap(): boolean }>(),
		playButton = $state<HTMLElement | null>(null),
		now = $state(0),
		generation = 0,
		announcement = $state('');
	const active = $derived(phase === 'playing' || phase === 'paused' || phase === 'resuming');
	const remaining = $derived(Math.max(0, Math.ceil(((host.waveEnd ?? now) - now) / 1000)));
	const errorText = $derived(
		issue === 'denied'
			? m.denied()
			: issue === 'unavailable'
				? m.unavailable()
				: issue === 'worklet'
					? m.worklet()
					: ''
	);

	function stopCapture() {
		generation++;
		capture?.stop();
		capture = undefined;
	}
	function leave() {
		stopCapture();
		run = undefined;
		issue = null;
		phase = 'menu';
	}
	function focusPlay() {
		void tick().then(() => playButton?.focus());
	}
	function finish(count: number) {
		if (phase !== 'playing' || !run) return;
		const ended = run,
			end = Date.now();
		leave();
		last = count;
		now = end;
		announcement = `${m.last()}. ${m.result({ count })}`;
		focusPlay();
		void ended.finish(count, end);
	}
	function begin() {
		score = 0;
		announcement = '';
		run = bridge.beginRun();
		phase = 'playing';
	}
	function pause() {
		stopCapture();
		issue = null;
		phase = run ? 'paused' : 'menu';
	}
	function listen(resume: boolean) {
		stopCapture();
		const id = generation;
		issue = null;
		phase = resume ? 'resuming' : 'setup';
		capture = startClapCapture({
			onReady() {
				if (id !== generation) return;
				if (document.hidden) {
					pause();
					return;
				}
				if (resume) phase = 'playing';
				else begin();
			},
			onClap() {
				if (id === generation && phase === 'playing' && !document.hidden) field?.clap();
			},
			onInterrupted() {
				if (id === generation) pause();
			},
			onError(reason) {
				if (id !== generation) return;
				pause();
				issue = reason;
			}
		});
	}
	function play() {
		if (phase !== 'menu' || !host.ready) return;
		issue = null;
		runMode = host.mode;
		if (runMode === 'clap') listen(false);
		else begin();
	}
	function selectMode(event: Event) {
		leave();
		bridge.selectMode((event.currentTarget as HTMLSelectElement).value as InputMode);
	}
	function changeLanguage(next: 'en' | 'nl') {
		locale = next;
		document.documentElement.lang = next;
		// Keep the mounted bridge and pending receipts, even if third-party cookies are blocked.
		void setLocale(next, { reload: false });
	}

	onMount(() => {
		const originalGetLocale = getLocale;
		locale = getLocale();
		overwriteGetLocale(() => locale);
		document.documentElement.lang = locale;
		const param = new URLSearchParams(location.search).get('seed');
		if (param !== null && Number.isSafeInteger(Number(param))) seed = Number(param);
		bridge = connectHost((next) => {
			if (next.mode !== host.mode && !active) leave();
			host = next;
		});
		const update = () => (now = Date.now());
		update();
		const timer = window.setInterval(update, 1000);
		function visibility() {
			update();
			if (document.hidden && runMode === 'clap' && phase !== 'menu') pause();
		}
		document.addEventListener('visibilitychange', visibility);
		window.addEventListener('pagehide', leave);
		return () => {
			overwriteGetLocale(originalGetLocale);
			leave();
			clearInterval(timer);
			bridge.destroy();
			document.removeEventListener('visibilitychange', visibility);
			window.removeEventListener('pagehide', leave);
		};
	});
</script>

<svelte:head><title>Hop · {m.desert()}</title></svelte:head>
{#key locale}
	<main class:running={active}>
		<header>
			<div class="wordmark">
				<svg aria-hidden="true" viewBox="0 0 32 32">
					<rect width="32" height="32" rx="9" fill="currentColor" /><path
						d="m5 23 8-14 4 7 3-5 7 12z"
						fill="#ffdb89"
					/><circle cx="22" cy="8" r="2.5" fill="#f69a6b" />
				</svg>
				GAMEBUS <span>/</span> HOP
			</div>
			{#if !active}<select
					class="language"
					aria-label={m.language()}
					value={locale}
					onchange={(e) => changeLanguage(e.currentTarget.value as 'nl' | 'en')}
				>
					<option value="en">English</option><option value="nl">Nederlands</option>
				</select>{/if}
		</header>
		<div role="status" class="sr-only">{announcement}</div>
		{#if active}
			<div class="dashboard">
				<h1>Hop<span aria-hidden="true">.</span></h1>
				<div class="counter">{m.score()} <strong data-testid="score">{score}</strong></div>
			</div>
			<Playfield
				bind:this={field}
				mode={runMode}
				label={m.field()}
				{seed}
				paused={phase !== 'playing'}
				onscore={(v: number) => (score = v)}
				onfinish={finish}
			/>
			{#if phase !== 'playing'}<div class="controls">
					<p>{phase === 'resuming' ? m.listen() : m.paused()}</p>
					{#if issue}<p role="alert" data-testid="mic-error">{errorText}</p>{/if}
					<Button data-testid="resume" disabled={phase === 'resuming'} onclick={() => listen(true)}>
						{issue ? m.retry() : m.resume()}
					</Button>
					<Button variant="outline" onclick={leave}>{m.end_run()}</Button>
				</div>{/if}
		{:else}
			{#if host.waveEnd !== null}<div class="wave" data-testid="countdown">
					<span>{m.wave()}</span><b>
						{m.remaining({
							d: Math.floor(remaining / 86400),
							h: Math.floor(remaining / 3600) % 24,
							m: Math.floor(remaining / 60) % 60,
							s: remaining % 60
						})}
					</b>
				</div>{/if}
			<section class="poster" aria-labelledby="title">
				<img class="landscape" src={desert} alt="" />
				<div class="poster-text">
					<p><span aria-hidden="true">01 /</span> {m.desert()}</p>
					<h1 id="title">Hop<span>.</span></h1>
				</div>
				<img class="mascot" src={dino} alt="" />
				<div class="trail-mark" aria-hidden="true"><b>01</b><i></i><span>◇</span></div>
			</section>
			<section class="controls" aria-label={m.mode()}>
				{#if last !== null}<div class="last" data-testid="last-run">
						<b>{m.last()}</b><span>{m.result({ count: last })}</span>
					</div>{/if}
				<div class="briefing">
					<h2>{m.tagline()}</h2>
					<p>{host.mode === 'tap' ? m.tap_hint() : m.clap_hint()}</p>
				</div>
				<div class="setting">
					<label for="mode">{m.mode()}</label>
					{#if host.locked}<strong data-testid="active-mode">
							{host.mode === 'tap' ? m.tap() : m.clap()}
						</strong>
					{:else}<select
							id="mode"
							data-testid="mode"
							value={host.mode}
							onchange={selectMode}
							disabled={!host.ready}
						>
							<option value="tap">{m.tap()}</option><option value="clap">{m.clap()}</option>
						</select>{/if}
				</div>
				{#if host.invalidMode}<p>{m.invalid()}</p>{/if}
				{#if issue}<p data-testid="mic-error" role="alert">{errorText}</p>{/if}
				<Button
					size="lg"
					class="launch"
					data-testid="play"
					bind:ref={playButton}
					disabled={!host.ready || phase === 'setup'}
					onclick={play}
					onkeydown={(e: KeyboardEvent) => {
						if (e.repeat && (e.code === 'Space' || e.key === 'Enter')) e.preventDefault();
					}}
				>
					{!host.ready
						? m.connect()
						: phase === 'setup'
							? m.listen()
							: issue
								? m.retry()
								: last !== null
									? m.again()
									: m.play()}
				</Button>
				{#if phase === 'setup'}<Button variant="outline" onclick={leave}>{m.cancel()}</Button>{/if}
			</section>
			{#if host.standings !== null}<Standings rows={host.standings} />{/if}
		{/if}
	</main>
{/key}

<style>
	main {
		max-width: 66rem;
		margin: 0 auto;
		padding: clamp(0.8rem, 3vw, 2rem);
		min-width: 0;
	}
	main.running {
		position: fixed;
		inset: 0;
		margin: 0;
		padding: 0;
		max-width: none;
		overflow: hidden;
	}
	.running header {
		display: none;
	}
	.running .dashboard {
		position: absolute;
		inset: max(0.75rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) auto
			max(1rem, env(safe-area-inset-left));
		z-index: 1;
		padding: 0;
		pointer-events: none;
	}
	.dashboard h1,
	.counter {
		background: #183e3a;
		color: #fff3cb;
		box-shadow: 0 3px 0 #43342235;
		border-radius: 1rem;
		padding: 0.15rem 0.85rem;
	}
	.dashboard h1 {
		font-style: italic;
		letter-spacing: -0.07em;
	}
	.dashboard h1 span {
		color: #ffae71;
	}
	.counter {
		font:
			700 0.76rem ui-monospace,
			monospace;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.running .controls {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: min(22rem, 90%);
		max-height: 90%;
		overflow: auto;
		margin: 0;
	}
	header,
	.wordmark,
	.wave,
	.setting,
	.last,
	.dashboard,
	.counter {
		display: flex;
		align-items: center;
		gap: 0.7rem;
	}
	header,
	.wave,
	.last,
	.dashboard {
		justify-content: space-between;
	}
	header {
		margin-bottom: 1rem;
	}
	.wordmark,
	.poster-text p {
		font-size: 0.72rem;
		font-weight: 850;
		letter-spacing: 0.16em;
	}
	.wordmark svg {
		width: 2rem;
		height: 2rem;
	}
	.wordmark span,
	.poster-text h1 span {
		color: #b95127;
	}
	select {
		font: inherit;
		color: inherit;
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		background-color: var(--card);
		padding: 0.4rem 2.2rem 0.4rem 0.7rem;
	}
	select.language {
		font-size: 0.8rem;
	}
	.wave,
	.last {
		flex-wrap: wrap;
		padding: 0.7rem 1rem;
		background: var(--secondary);
		border-radius: 0.65rem;
		margin-bottom: 0.7rem;
		font-variant-numeric: tabular-nums;
	}
	.poster {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		min-height: clamp(17rem, 39vw, 27rem);
		border-radius: 1.4rem;
		background-color: #ffda9e;
		background-size: cover;
		background-position: center;
		display: flex;
		align-items: flex-start;
		padding: clamp(1.4rem, 5vw, 3rem);
	}
	.poster::before {
		content: '';
		position: absolute;
		inset: 0;
		border: 1px solid #874f392b;
		border-radius: inherit;
		z-index: -1;
	}
	.poster .landscape {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		z-index: -2;
	}
	.poster .mascot {
		position: absolute;
		right: 14%;
		bottom: 21%;
		width: clamp(6.4rem, 25%, 15rem);
		max-height: 85%;
		object-fit: contain;
	}
	.poster-text p {
		text-transform: uppercase;
		display: flex;
		align-items: center;
		gap: 0.65rem;
		font:
			700 clamp(0.66rem, 1.4vw, 0.85rem) ui-monospace,
			monospace;
		letter-spacing: 0.14em;
	}
	.poster-text p span {
		color: #8b4c34;
	}
	.trail-mark {
		position: absolute;
		bottom: 5%;
		left: 5%;
		right: 5%;
		display: flex;
		align-items: center;
		gap: 0.65rem;
		color: #fff0c6;
		font:
			700 0.72rem ui-monospace,
			monospace;
		letter-spacing: 0.15em;
	}
	.trail-mark i {
		width: 4rem;
		border-top: 2px dotted currentColor;
	}
	.poster::after {
		content: '';
		position: absolute;
		z-index: -1;
		right: 15%;
		bottom: 20%;
		width: 17%;
		height: 2.4%;
		background: #965d3f60;
		border-radius: 50%;
	}
	.poster-text h1 {
		font-size: clamp(5.5rem, 16vw, 11rem);
		font-style: italic;
		text-shadow: 0 0.027em #fff0bc;
		font-weight: 900;
		line-height: 0.95;
		letter-spacing: -0.09em;
	}
	.controls {
		margin-top: 1rem;
		padding: clamp(1rem, 3vw, 2rem);
		background: var(--card);
		border: 1px solid var(--border);
		border-radius: 1rem;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 0.8rem;
	}
	h2 {
		font-weight: 760;
		font-size: clamp(1.25rem, 4vw, 1.85rem);
		line-height: 1.18;
	}
	.setting {
		flex-wrap: wrap;
		font-size: 0.95rem;
	}
	.setting label {
		font-weight: 600;
	}
	.controls p {
		color: var(--muted-foreground);
	}
	.briefing p {
		margin-top: 0.65rem;
		max-width: 47ch;
		font-size: 0.94rem;
		line-height: 1.55;
	}
	main:not(.running) .controls {
		box-shadow: 0 5px 0 #dfd4bb55;
	}
	@media (min-width: 660px) {
		main:not(.running) .controls {
			display: grid;
			grid-template-columns: minmax(0, 1.5fr) minmax(12rem, 1fr);
			column-gap: clamp(2rem, 6vw, 5rem);
			align-items: center;
		}
		.briefing {
			grid-column: 1;
			grid-row: span 2;
		}
		.setting {
			grid-column: 2;
			justify-content: space-between;
		}
		.controls :global(.launch) {
			grid-column: 2;
		}
		.controls > p,
		.controls .last {
			grid-column: 1/-1;
		}
	}
	.controls :global(.launch) {
		height: 3.1rem;
		font-size: 1.05rem;
		font-weight: 700;
	}
	.last {
		margin: 0;
	}
	.dashboard {
		padding: 0.3rem 0 1rem;
	}
	.dashboard h1 {
		font-weight: 850;
		font-size: 2rem;
	}
	.counter strong {
		min-width: 2ch;
		font-size: 1.8rem;
		font-variant-numeric: tabular-nums;
	}
	@media (max-height: 480px) {
		.poster {
			min-height: 10rem;
		}
		.poster-text h1 {
			font-size: 5rem;
		}
		main {
			padding-block: 0.4rem;
		}
		header {
			margin-bottom: 0.25rem;
		}
		.dashboard {
			padding: 0;
		}
		.dashboard h1 {
			font-size: 1.4rem;
		}
	}
</style>
