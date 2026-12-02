export type InputMode = 'tap' | 'clap';
export type Standing = {
	participantId: string;
	displayName: string;
	anonymousNumber?: number;
	bestScore: number | null;
	rank: number | null;
	isCurrentUser: boolean;
};
export type HostState = {
	ready: boolean;
	mode: InputMode;
	locked: boolean;
	invalidMode: boolean;
	waveEnd: number | null;
	nextStart: number | null;
	standings: Standing[] | null;
};

function record(value: unknown): Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}

const isMode = (value: unknown): value is InputMode => value === 'tap' || value === 'clap';

export function resolveMode(task: unknown, settings: unknown, link: unknown, choice?: InputMode) {
	const prescribed = [task, settings].find(isMode);
	return {
		mode: prescribed ?? choice ?? (isMode(link) ? link : 'tap'),
		locked: prescribed !== undefined,
		invalidMode: [task, settings, link].some((v) => v != null && !isMode(v))
	};
}

export function waveInstant(value: unknown): number | null {
	if (typeof value !== 'string') return null;
	const match =
		/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(
			value
		);
	if (!match) return null;
	const day = new Date(`${match[1]}T00:00:00Z`);
	const stamp = Date.parse(value);
	return Number.isFinite(stamp) &&
		Number.isFinite(day.getTime()) &&
		day.toISOString().startsWith(match[1])
		? stamp
		: null;
}

function id(value: unknown) {
	return (
		(typeof value === 'string' && value.trim()) ||
		(Number.isSafeInteger(value) ? String(value) : null)
	);
}

const validScore = (value: unknown): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function memberName(row: Record<string, unknown>) {
	return (
		row.name ??
		[row.firstName, row.lastName]
			.filter((n) => typeof n === 'string')
			.join(' ')
			.trim()
	);
}

export function rankStandings(collection: unknown, numberUnnamed = false): Standing[] | null {
	const { rows, roster, scores } = record(collection);
	const projected = Array.isArray(rows);
	const members = projected ? rows : roster;
	if (!Array.isArray(members)) return null;
	const byId = new Map<string, Standing>();
	for (const raw of members) {
		const row = record(raw);
		const participantId = id(projected ? row.participantId : row.id);
		if (!participantId || byId.has(participantId)) continue;
		const name = projected ? row.displayName : memberName(row);
		byId.set(participantId, {
			participantId,
			displayName:
				(typeof name === 'string' && name.trim()) || (numberUnnamed ? '' : participantId),
			bestScore: projected && validScore(row.bestScore) ? row.bestScore : null,
			isCurrentUser: row.isCurrentUser === true,
			rank: null
		});
	}
	const { waveId, runs } = record(scores);
	if (!projected && id(waveId) && Array.isArray(runs)) {
		for (const raw of runs) {
			const run = record(raw);
			if (run.waveId !== waveId || !validScore(run.obstacleCount)) continue;
			const member = byId.get(id(run.participantId) ?? '');
			if (member) member.bestScore = Math.max(member.bestScore ?? 0, run.obstacleCount);
		}
	}
	if (numberUnnamed) {
		[...byId.keys()].sort(compare).forEach((key, i) => {
			const row = byId.get(key)!;
			if (!row.displayName) row.anonymousNumber = i + 1;
		});
	}
	const ranked = [...byId.values()].sort(
		(a, b) =>
			(b.bestScore ?? -1) - (a.bestScore ?? -1) ||
			compare(a.displayName, b.displayName) ||
			compare(a.participantId, b.participantId)
	);
	for (const [i, row] of ranked.entries()) {
		if (row.bestScore !== null)
			row.rank = i && ranked[i - 1].bestScore === row.bestScore ? ranked[i - 1].rank : i + 1;
	}
	return ranked;
}

function showcaseStandings({ scores, members }: Record<string, unknown>) {
	if (!Array.isArray(scores)) return rankStandings({ roster: members });
	const names = new Map<string, unknown>();
	if (Array.isArray(members)) {
		for (const raw of members) {
			const member = record(raw);
			const membershipId = id(member.id);
			if (membershipId) names.set(membershipId, memberName(member));
		}
	}
	const rows = scores.map((raw) => {
		const { participantId, membershipId, bestScore } = record(raw);
		return { participantId, bestScore, displayName: names.get(id(membershipId) ?? '') };
	});
	return rankStandings({ rows }, true);
}

export function connectHost(
	onChange: (state: HostState) => void,
	originList: string = typeof import.meta.env.VITE_GAMEBUS_ORIGINS === 'string'
		? import.meta.env.VITE_GAMEBUS_ORIGINS
		: ''
) {
	const parent = window.parent;
	const embedded = parent !== window;
	const allowed = new Set(
		originList
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
	);
	const subdomainSuffixes = [...allowed].flatMap((entry) => {
		const match = /^https:\/\/\*\.([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(entry);
		return match ? ['.' + match[1].toLowerCase()] : [];
	});
	function allowsOrigin(sender: string) {
		if (!/^https?:\/\//.test(sender)) return false;
		if (allowed.has(sender)) return true;
		if (!sender.startsWith('https://') || !subdomainSuffixes.length) return false;
		const url = new URL(sender);
		return !url.port && subdomainSuffixes.some((suffix) => url.hostname.endsWith(suffix));
	}
	const link = new URL(window.location.href).searchParams.get('inputMode');
	let origin: string | undefined;
	let closed = false;
	let collectionsReceived = false;
	let taskMode: unknown;
	let settingsMode: unknown;
	let choice: InputMode | undefined;
	let waveEnd: number | null = null;
	let nextStart: number | null = null;
	let readyTimer: number | undefined;
	let standings: Standing[] | null = null;
	const pending = new Map<string, (activityId: string | null) => void>();

	function publish() {
		onChange({
			ready: !embedded || collectionsReceived || isMode(taskMode),
			...resolveMode(taskMode, settingsMode, link, choice),
			waveEnd,
			nextStart,
			standings
		});
	}
	function receive(event: MessageEvent<unknown>) {
		if (
			closed ||
			event.source !== parent ||
			!allowsOrigin(event.origin) ||
			(origin && origin !== event.origin)
		)
			return;
		const message = record(event.data);
		if (!message.data || typeof message.data !== 'object' || Array.isArray(message.data)) return;
		const data = record(message.data);
		if (message.type === 'INPUT_COLLECTIONS' || message.type === 'TASK') {
			origin ??= event.origin;
			if (message.type === 'TASK') taskMode = record(data.configuration).inputMode;
			else {
				collectionsReceived = true;
				window.clearInterval(readyTimer);
				settingsMode = record(record(data.hop).settings).inputMode;
				const showcase = record(data.hopGameInput);
				const waves = 'hopGameInput' in data ? showcase.waves : record(data.showcaseWave).current;
				if (Array.isArray(waves)) {
					const rows = waves.map(record);
					waveEnd = waveInstant(rows.find((row) => row.order === 2)?.end);
					nextStart = waveInstant(rows.find((row) => row.order === 3)?.start);
				} else {
					const projection = record(waves);
					waveEnd = waveInstant(projection.end);
					nextStart = waveInstant(projection.nextStart);
				}
				standings =
					'hopGameInput' in data ? showcaseStandings(showcase) : rankStandings(data.gameStandings);
			}
			publish();
		} else if (
			origin &&
			message.type === 'ACTIVITY_RESULT' &&
			typeof message.requestId === 'string' &&
			data.operation === 'create'
		) {
			pending.get(message.requestId)?.(
				data.success === true && typeof data.id === 'string' && data.id.trim() ? data.id : null
			);
		}
	}
	if (embedded) {
		window.addEventListener('message', receive);
		const signalReady = () => parent.postMessage({ type: 'IFRAME_READY' }, '*');
		// Core can reset readiness on iframe load, after Hop has mounted.
		readyTimer = window.setInterval(signalReady, 1000);
		signalReady();
	}
	publish();
	return {
		selectMode(mode: InputMode) {
			if (closed || !isMode(mode) || isMode(taskMode) || isMode(settingsMode)) return;
			choice = mode;
			publish();
		},
		beginRun(start = Date.now()) {
			let finished = false;
			return {
				finish(score: number, end = Date.now()): Promise<string | null> {
					if (finished || closed || !embedded || !origin || !validScore(score))
						return Promise.resolve(null);
					finished = true;
					const target = origin;
					const requestId = crypto.randomUUID();
					return new Promise((resolve) => {
						const settle = (activityId: string | null) => {
							window.clearTimeout(timer);
							pending.delete(requestId);
							resolve(activityId);
						};
						const timer = window.setTimeout(() => settle(null), 30_000);
						pending.set(requestId, settle);
						parent.postMessage(
							{
								type: 'SILENT_ACTIVITY',
								requestId,
								data: {
									template: 'showcase-run',
									start: new Date(start).toISOString(),
									end: new Date(end).toISOString(),
									properties: [{ template: 'obstacleCount', obj: { value: score } }]
								}
							},
							target
						);
					});
				}
			};
		},
		destroy() {
			closed = true;
			window.clearInterval(readyTimer);
			window.removeEventListener('message', receive);
			for (const settle of pending.values()) settle(null);
		}
	};
}
