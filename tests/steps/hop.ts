import { expect, type Frame, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();
const hostURL = 'http://127.0.0.1:4280/';
const now = Date.parse('2026-12-01T00:00:00Z');
type Envelope = { type: string; data: unknown; requestId?: string };
type Write = {
	type: string;
	requestId: string;
	data: { template: string; properties: unknown[]; id?: string };
};
type Fixture = typeof window & { writes: Write[]; mediaRequests: number };
const game = (page: Page): Frame =>
	page.frames().find((f) => f.name() === 'hop') ?? page.mainFrame();
const id = (page: Page, key: string) => game(page).getByTestId(key);
const field = (page: Page) => id(page, 'playfield');
const task = (inputMode: string) => ({
	type: 'TASK',
	data: {
		id: 'desert',
		configuration: { inputMode },
		activityTemplates: [{ slug: 'showcase-run' }]
	}
});
const collection = (data: unknown) => ({ type: 'INPUT_COLLECTIONS', data });
const clap = collection({ hop: { settings: { inputMode: 'clap' } } });
const writes = (p: Page) => p.evaluate(() => (window as Fixture).writes);

async function prepare(page: Page, mockDenial = true) {
	await page.clock.install({ time: now - 60000 });
	await page.clock.pauseAt(now);
	if (mockDenial)
		await page.addInitScript(() => {
			(window as Fixture).mediaRequests = 0;
			Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
				value: () => {
					(window as Fixture).mediaRequests++;
					return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
				}
			});
		});
}

async function embed(page: Page, base: string, packets: Envelope[], delegate = true) {
	await prepare(page, delegate);
	await page.goto(hostURL);
	await page.evaluate(
		({ src, packets, delegate }) => {
			const child = document.createElement('iframe');
			child.name = 'hop';
			child.width = '390';
			child.height = '750';
			if (delegate) child.allow = 'microphone';
			const origin = new URL(src).origin;
			(window as Fixture).writes = [];
			window.addEventListener('message', ({ data, origin: from, source }: MessageEvent<Write>) => {
				if (from !== origin || source !== child.contentWindow) return;
				if (data.type === 'IFRAME_READY')
					packets.forEach((p) => child.contentWindow!.postMessage(p, origin));
				if (['ACTIVITY', 'SILENT_ACTIVITY'].includes(data.type))
					(window as Fixture).writes.push(data);
			});
			child.src = src;
			document.body.append(child);
		},
		{ src: new URL('?seed=42&inputMode=clap', base).href, packets, delegate }
	);
	await expect(page.frameLocator('iframe').getByTestId('play')).toBeEnabled();
}

async function send(page: Page, packet: Envelope) {
	await page.evaluate((packet) => {
		const child = document.querySelector('iframe')!;
		child.contentWindow!.postMessage(packet, new URL(child.src).origin);
	}, packet);
}

const start = async (page: Page) => {
	await id(page, 'play').click();
};
const grounded = async (page: Page) => {
	await expect(field(page)).toHaveAttribute('data-height', /^0(?:\.0+)?$/);
};
const num = async (page: Page, attr: string) =>
	Number(await field(page).getAttribute(`data-${attr}`));

Given('I open standalone Hop', async ({ page, baseURL }) => {
	await prepare(page);
	await page.goto(new URL('?seed=42', baseURL).href);
	await expect(id(page, 'play')).toBeEnabled();
});
Then('the extra homepage labels are absent', async ({ page }) => {
	await expect(game(page).locator('header')).not.toContainText(/GAMEBUS|HOP/);
	await expect(game(page).locator('.poster')).toHaveText('Hop.');
	await expect(game(page).locator('.trail-mark, select')).toHaveCount(0);
});
Given('I open the clap link on a phone', async ({ page, baseURL }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await prepare(page);
	await page.goto(new URL('?seed=42&inputMode=clap', baseURL).href);
});
Then('clap is selected but editable', async ({ page }) => {
	await expect(id(page, 'mode')).toContainText(/clap/i);
	await expect(id(page, 'mode')).toBeEnabled();
});
When('I choose tap and start', async ({ page }) => {
	await id(page, 'mode').click();
	await page.clock.runFor(200);
	await game(page).getByRole('option', { name: /tap/i }).click();
	await expect(id(page, 'mode')).toContainText(/tap/i);
	await page.clock.runFor(200);
	await start(page);
});
When('I start a run', async ({ page }) => start(page));
Then('the backdrop drifts right as the first cactus moves left', async ({ page }) => {
	const ridge = field(page).locator('pattern').first();
	const before = Number(await ridge.getAttribute('x'));
	const cactus = await num(page, 'next-x');
	await page.clock.runFor(320);
	expect(Number(await ridge.getAttribute('x'))).toBeGreaterThan(before);
	expect(await num(page, 'next-x')).toBeLessThan(cactus);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.clock.runFor(320);
	await expect(ridge).toHaveAttribute('x', '0');
});
Then('the dinosaur is grounded with zero points', async ({ page }) => {
	await grounded(page);
	await expect(id(page, 'score')).toContainText(/\b0\b/);
});
When('I tap the playfield', async ({ page }) => {
	await field(page).tap({ force: true });
	await page.clock.runFor(64);
});
Then('the dinosaur jumps without requesting audio', async ({ page }) => {
	expect(await num(page, 'height')).toBeGreaterThan(0);
	expect(await game(page).evaluate(() => (window as Fixture).mediaRequests)).toBe(0);
});
Then('the playfield fits the phone', async ({ page }) => {
	await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
	await expect
		.poll(() =>
			field(page).evaluate((el) => {
				const { x, y, width, height } = el.getBoundingClientRect();
				return x === 0 && y === 0 && width === innerWidth && height === innerHeight;
			})
		)
		.toBe(true);
});
Then('another tap in midair boosts the dinosaur', async ({ page }) => {
	await page.clock.runFor(240);
	await field(page).tap({ force: true });
	await page.clock.runFor(240);
	expect(await num(page, 'height')).toBeGreaterThan(120);
});
When('I hold Space and press Arrow Up in midair', async ({ page }) => {
	await page.keyboard.down('Space');
	await page.clock.runFor(128);
	expect(await num(page, 'height')).toBeGreaterThan(0);
	await page.keyboard.press('ArrowUp');
	await page.keyboard.down('Space');
});
Then('the dinosaur lands without another jump', async ({ page }) => {
	await page.clock.runFor(400);
	expect(await num(page, 'height')).toBeGreaterThan(120); // above the single-jump apex
	await page.clock.runFor(800);
	await grounded(page);
	await page.keyboard.down('Space');
	await page.clock.runFor(64);
	await grounded(page);
	await page.keyboard.up('Space');
});
const savedX = new WeakMap<Page, number>();
async function hidden(page: Page, value: boolean) {
	await game(page).evaluate((hidden) => {
		Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
		Object.defineProperty(document, 'visibilityState', {
			configurable: true,
			value: hidden ? 'hidden' : 'visible'
		});
		document.dispatchEvent(new Event('visibilitychange'));
	}, value);
}
When('I hide the game for ten seconds', async ({ page }) => {
	savedX.set(page, await num(page, 'next-x'));
	await hidden(page, true);
	await page.clock.runFor(10000);
});
Then('it resumes at the same obstacle', async ({ page }) => {
	await hidden(page, false);
	expect(await num(page, 'next-x')).toBe(savedX.get(page));
});
When('I let the next cactus hit me', async ({ page }) => {
	await page.clock.runFor(6000);
	await expect(id(page, 'last-run')).toBeVisible();
});
Then('the result is {int} and replay has focus', async ({ page }, score: number) => {
	await expect(id(page, 'last-run')).toContainText(new RegExp(`\\b${score}\\b`));
	await expect(id(page, 'play')).toBeFocused();
});
Then('microphone denial offers retry', async ({ page }) => {
	await expect(id(page, 'mic-error')).toBeVisible();
	await expect(id(page, 'play')).toHaveAccessibleName(/retry/i);
});
When('I select Dutch', async ({ page }) => {
	await game(page).getByRole('combobox', { name: 'Language' }).click();
	await game(page).getByRole('option', { name: 'Nederlands' }).click();
});
Then('play and the page language are Dutch', async ({ page }) => {
	await expect(game(page).locator('html')).toHaveAttribute('lang', 'nl');
	await expect(id(page, 'play')).toHaveAccessibleName(/speel|spelen/i);
});
Given(
	'the host supplies a tap task {word} clap collections',
	async ({ page, baseURL }, order: string) => {
		await embed(page, baseURL!, order === 'before' ? [task('tap'), clap] : [clap, task('tap')]);
	}
);
Then('tap is locked', async ({ page }) => {
	await expect(id(page, 'active-mode')).toContainText(/tap/i);
	await expect(id(page, 'mode')).toHaveCount(0);
});
Given('the host locks clap without delegating the microphone', async ({ page, baseURL }) => {
	await embed(page, baseURL!, [task('clap'), collection({})], false);
	expect(
		await game(page).evaluate(() =>
			(
				document as Document & { featurePolicy: { allowsFeature: (name: string) => boolean } }
			).featurePolicy.allowsFeature('microphone')
		)
	).toBe(false);
});
Then('the mode picker is absent', async ({ page }) => {
	await expect(id(page, 'mode')).toHaveCount(0);
});
Given('a GameBus page sends invalid settings for a clap link', async ({ page, baseURL }) =>
	embed(page, baseURL!, [collection({ hop: { settings: { inputMode: 'dance' } } })])
);
Then('the mode warning is visible', async ({ page }) => {
	await expect(
		game(page).getByText(/invalid|unsupported|unrecogni|unknown|not supported/i)
	).toBeVisible();
});
const showcaseMembers = ['Sam', 'Noor', 'Bo', 'Alex'].map((firstName) => ({
	id: `member-${firstName.toLowerCase()}`,
	firstName
}));
const showcaseScores = [
	{ participantId: 'user-c', membershipId: 'member-bo', bestScore: 0 },
	{ participantId: 'user-a', membershipId: 'member-alex', bestScore: null },
	{ participantId: 'user-d', membershipId: 'member-noor', bestScore: 9 },
	{ participantId: 'user-b', membershipId: 'member-sam', bestScore: 9 }
];
Given(
	'the showcase sends visible group members and their scores in a different order',
	async ({ page, baseURL }) => {
		await embed(page, baseURL!, [
			task('tap'),
			collection({ hopGameInput: { members: showcaseMembers, scores: showcaseScores } })
		]);
	}
);
Then('Noor and Sam tie on nine, Bo has zero and Alex is unplayed', async ({ page }) => {
	const board = id(page, 'standings');
	const rows = board.locator('tbody tr, li');
	await expect(rows).toHaveCount(4);
	for (const [i, pattern] of [/1.*Noor.*9/s, /1.*Sam.*9/s, /3.*Bo.*0/s, /—.*Alex.*—/s].entries())
		await expect(rows.nth(i)).toContainText(pattern);
});
Then('no countdown is shown', async ({ page }) => {
	await expect(id(page, 'countdown')).toHaveCount(0);
});
When('the showcase refreshes the scores without visible members', async ({ page }) =>
	send(page, collection({ hopGameInput: { scores: [...showcaseScores].reverse() } }))
);
When('the showcase returns updated scores with the saved run', async ({ page }) => {
	const [run] = await writes(page);
	await send(page, receipt(run, true));
	const scores = showcaseScores.map((row) =>
		row.membershipId === 'member-alex' ? { ...row, bestScore: 4 } : row
	);
	await send(page, collection({ hopGameInput: { members: showcaseMembers, scores } }));
});
Then(
	"the leaderboard shows the runner's new score of {int} at the correct rank",
	async ({ page }, score: number) => {
		const board = id(page, 'standings').getByRole('table');
		await expect(board).toBeVisible();
		await expect(board.getByRole('rowheader')).toHaveText([/Noor$/, /Sam$/, /Alex$/, /Bo$/]);
		await expect(board.getByRole('cell')).toHaveText([
			'1',
			'9',
			'1',
			'9',
			'3',
			String(score),
			'4',
			'0'
		]);
		expect(await writes(page)).toHaveLength(1);
	}
);
Then(
	'the ranked scores remain visible with participant numbers instead of names',
	async ({ page }) => {
		const rows = id(page, 'standings').locator('tbody tr');
		await expect(rows).toHaveText([
			/1.*Participant 2.*9/s,
			/1.*Participant 4.*9/s,
			/3.*Participant 3.*0/s,
			/—.*Participant 1.*—/s
		]);
	}
);
When('the host sends an empty roster', async ({ page }) =>
	send(page, collection({ hopGameInput: { members: [] } }))
);
Then('the empty standings are visible', async ({ page }) => {
	await expect(id(page, 'standings')).toBeVisible();
	await expect(id(page, 'standings')).toContainText(/no |empty/i);
});
const wave = (sec: number) =>
	collection({
		hopGameInput: {
			waves: [
				{ order: 3, start: new Date(now + (sec + 60) * 1000).toISOString() },
				{ order: 1, end: new Date(now + 86400000).toISOString() },
				{ order: 2, end: new Date(now + sec * 1000).toISOString() }
			]
		}
	});
Given('a GameBus page sends only a wave deadline', async ({ page, baseURL }) => {
	await embed(page, baseURL!, [wave(45)]);
	await id(page, 'mode').click();
	await page.clock.runFor(200);
	await game(page).getByRole('option', { name: /tap/i }).click();
	await expect(id(page, 'mode')).toContainText(/tap/i);
	await page.clock.runFor(200);
});
Then('only the countdown is visible', async ({ page }) => {
	await expect(id(page, 'countdown')).toContainText('45');
	await expect(id(page, 'next-countdown')).toContainText('1m 45s');
	await expect(id(page, 'standings')).toHaveCount(0);
});
When('the host extends the deadline', async ({ page }) => send(page, wave(75)));
Then('the countdown shows the revised time', async ({ page }) => {
	await expect(id(page, 'countdown')).toContainText(/15/);
});
When('the wave expires during the run', async ({ page }) => {
	await page.clock.setSystemTime(now + 76000);
	await page.clock.runFor(1000);
	await expect(field(page)).toBeVisible();
});
When('the host clears collections', async ({ page }) => send(page, collection({})));
When('I clear {int} cacti', async ({ page }, count: number) => {
	for (let i = 0; i < count; i++) {
		const distance = await num(page, 'next-x');
		const speed = await num(page, 'speed');
		await page.clock.runFor(Math.max(0, Math.round(1000 * ((distance - 120) / speed - 0.32))));
		await page.keyboard.press(i % 2 ? 'ArrowUp' : 'Space');
		await page.clock.runFor(850);
		await expect(id(page, 'score')).toContainText(new RegExp(`\\b${i + 1}\\b`));
	}
});
Then('GameBus has received {int} creates', async ({ page }, n: number) => {
	await expect.poll(() => writes(page)).toHaveLength(n);
});
Then('the host receives a create for {int}', async ({ page }, score: number) => {
	const last = (await writes(page)).at(-1)!;
	expect(last.type).toBe('SILENT_ACTIVITY');
	expect(last.requestId).toBeTruthy();
	expect(last.data.id).toBeUndefined();
	expect(last.data.template).toBe('showcase-run');
	expect(last.data.properties).toContainEqual({ template: 'obstacleCount', obj: { value: score } });
});
When('the host pushes refreshed standings while I am playing', async ({ page }) => {
	await send(
		page,
		collection({
			gameStandings: { rows: [{ participantId: 1, displayName: 'Accepted player', bestScore: 4 }] }
		})
	);
});
Then('the refreshed standings are visible', async ({ page }) => {
	await expect(id(page, 'standings')).toContainText(/Accepted player.*4/s);
});
const receipt = (write: Write, success: boolean) => ({
	type: 'ACTIVITY_RESULT',
	requestId: write.requestId,
	data: {
		operation: 'create',
		success,
		...(success ? { id: 'b5345f54-f3b3-4a25-90b5-6ab9081d789a' } : { message: 'Rejected' })
	}
});
When('the host rejects the newest write and acknowledges the oldest twice', async ({ page }) => {
	const [a, b] = await writes(page);
	expect(a.requestId).not.toBe(b.requestId);
	await send(page, receipt(b, false));
	await send(page, receipt(a, true));
	await send(page, receipt(a, true));
});
When('the host acknowledges the first run', async ({ page }) => {
	await send(page, receipt((await writes(page))[0], true));
});
Then('the previous result and standings stay visible in Dutch', async ({ page }) => {
	await expect(id(page, 'last-run')).toContainText('Vorige ronde');
	await expect(id(page, 'standings')).toContainText('Ranglijst');
	await expect(id(page, 'standings')).toContainText(/Accepted player.*4/s);
});
When('the host acknowledges after timeout', async ({ page }) => {
	await page.clock.fastForward(120000);
	await send(page, receipt((await writes(page))[0], true));
});
When('a sibling on the trusted origin sends a clap task', async ({ page }) => {
	await page.evaluate((packet) => {
		const sibling = document.createElement('iframe');
		document.body.append(sibling);
		sibling.contentDocument!.open();
		sibling.contentDocument!.write(
			`<script>parent.frames.hop.postMessage(${JSON.stringify(packet)},${JSON.stringify(new URL(document.querySelector('iframe')!.src).origin)})</script>`
		);
		sibling.contentDocument!.close();
	}, task('clap'));
});
