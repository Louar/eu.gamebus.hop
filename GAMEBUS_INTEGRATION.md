# Embedding Hop in GameBus

Hop plays standalone without contacting GameBus. In an embed, Core supplies configuration and standings, owns participant identity, and writes one activity per collision. Hop does not fetch the roster, call `/api/me/activities`, submit a microphone recording, or add a speculative score to the leaderboard.

**Deployment status:** The inspected Core working copy (HEAD `a7de4554`) delivers initial collections and accepts silent creates. Its page and task hosts do **not** send `ACTIVITY_RESULT` or refresh standings after a commit. Alez implements the iframe side of that newer contract. Hop supports it, but successfully posting a message is not proof of a committed activity. See [host changes](#host-changes-for-live-results) before enabling live reporting.

## Deploy and authorize

1. Set `VITE_GAMEBUS_ORIGINS` to a comma-separated list of trusted **parent** origins, without paths or trailing slashes. For example, in `.env.local`: `VITE_GAMEBUS_ORIGINS=http://localhost:5173,https://gamebus.eu,https://*.gamebus.eu`. The wildcard matches HTTPS subdomains at any depth on the default port, not `gamebus.eu` itself. Use it only if you trust every subdomain. For GitHub Pages, set the repository Actions variable of the same name to the comma-separated value and rebuild/deploy. An empty allowlist accepts no embed configuration; standalone still works. The bridge requires the actual parent window and pins its exact origin for this mount. Only the non-sensitive `IFRAME_READY` signal uses `*`.
2. Register a provider for the **Hop hosting** origin, e.g. `https://example.github.io`, and associate the provider with the `showcase-run` activity template. The origin is not a Pages repository path; use a dedicated trusted origin if other parties publish under the same host. Core's `resolveEmbeddedActivityProviderSlug` matches `template.slug` and `provider.origins`, not the iframe's self-reported identity. Add the property template `obstacleCount` to that activity (one required entry). These are the showcase's proposed slugs, not evidence that a target tenant already has them. Register or verify both before launch.
3. Require authentication. Enforce eligible Onboarded membership and wave eligibility **on the server** when accepting scores; menu visibility and provider matching alone cannot enforce either. Include accepted runs from tap and clap. Retain actual start and end instants for a run that crosses the exclusive deadline; the activity envelope has no separate wave field. Resolve the original wave using the run start, not a later refresh time.
4. Serve Hop over HTTPS. For clap, delegate `allow="microphone"` on each embedding iframe and permit its exact origin in the parent's HTTP header, e.g. `Permissions-Policy: microphone=(self "https://example.github.io")`. Both checked working-copy iframe elements have `allow="camera; microphone"`; ensure the deployed revision and all embedding ancestors permit microphone use. Hop needs no camera permission. Tap makes no media requests.

## Page and task setup

During a run, the playfield fills the browser viewport or the containing iframe. Hop does not request browser fullscreen or require fullscreen permission.

Replace example hosts and UUID placeholders with registered values. Configure optional input collections as described below, then link their IDs. For a Core external page (`POST /api/pages`):

```json
{
	"type": "externalPage",
	"slug": "/hop",
	"layout": "FULLSCREEN",
	"requiresAuthentication": true,
	"embedUrl": "https://example.github.io/hop.gamebus.eu/",
	"inputCollectionIds": ["<hop-id>", "<showcaseWave-id>", "<gameStandings-id>"]
}
```

For a task (`POST /api/missions/<mission-id>/milestones/<milestone-id>/tasks`):

```json
{
	"type": "USER_TRIGGERED_EMBEDDED",
	"slug": "hop",
	"title": { "en": "Hop", "nl": "Hop" },
	"order": 1,
	"url": "https://example.github.io/hop.gamebus.eu/",
	"configuration": { "inputMode": "tap" },
	"activityTemplateIds": ["<showcase-run-id>"],
	"inputCollectionIds": ["<hop-id>", "<showcaseWave-id>", "<gameStandings-id>"]
}
```

Do not set `appPageId` alongside a task URL. Task hosts deliver the task object (including `configuration`); external pages never send `TASK`. A valid task mode locks the mode above `hop.settings.inputMode`. Without either, `?inputMode=clap` preselects an editable mode, otherwise the default is `tap`. Unsupported values produce a localized hint and fall through; `null` means absent. Each run keeps its selected mode through collision.

## Inputs and projections

The v4 showcase page links one collection, `hopGameInput`. Its `waves` item is the array from `GET /api/waves`. Hop counts down to the `end` of wave order 2 (Getting the basics right) and the `start` of wave order 3 (Fit before new year's eve), regardless of array order. A missing row or invalid date hides only its countdown.

Hop ranks the `scores` array. Each row has a `participantId` (user ID), a `bestScore` (`0` is a played run; `null` means unplayed), and an optional `membershipId`. To display a name, Hop matches only `membershipId` to a visible `members[].id`, never `participantId` or array position. Without a matching name, Hop shows a participant number based on the sorted user IDs in the score projection, independent of rank and response order. If only `members` is available, Hop shows the visible roster without scores.

Create each named collection (`POST /api/input-collections`, body e.g. `{"key":"showcaseWave"}`). Add its individual requests (`POST /api/input-collections/<id>/input-requests`, e.g. `{"key":"current","endpoint":"<participant-readable-wave-projection>","doFailOnError":false,"doFailOnEmpty":false}`). The resolver GETs each endpoint in **Core's** session and uses the **whole JSON body** if the media type includes `application/json`, else plain text. It does not unwrap `data`, extract a JSON path, or join other items. It omits failed optional items; an empty JSON array is a value, not an absent collection.

| Collection key                | Request key | Endpoint response (Hop contract)                                                                                                                                                 |
| ----------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hop`                         | `settings`  | `{"inputMode":"clap"}`. Optional, can be a same-origin JSON resource.                                                                                                            |
| `showcaseWave`                | `current`   | A single wave object with `end`, e.g. from `GET /api/waves/<waveId>`.                                                                                                            |
| `gameStandings`               | `rows`      | Array of `{participantId,displayName,bestScore,isCurrentUser?}` from a participant-readable projection. Preferred: perform the roster left join and max on the server.           |
| `gameStandings` (alternative) | `roster`    | Direct response of `GET /api/groups/onboarded/members`. Core returns an array with `id` (**membership ID**), `firstName`, `lastName`, `picture`.                                 |
| `gameStandings` (alternative) | `scores`    | Projection `{"waveId":"W","runs":[{"participantId":"M","waveId":"W","obstacleCount":9}]}` where `M` is the **same membership ID** and only accepted Hop activities are returned. |

The collection names are from `gamebus-v4-showcase.md`; the item keys `current`, `rows`, `roster`, `scores`, and `settings` are deployment choices, not built-in resolver fields. Supply `rows` **or** `roster` plus `scores`. Here is a host-shaped message using the real roster response structure (illustrative data, not a captured tenant record):

```json
{
	"type": "INPUT_COLLECTIONS",
	"data": {
		"hop": { "settings": { "inputMode": "clap" } },
		"showcaseWave": { "current": { "end": "2026-12-07T00:00:00+01:00" } },
		"gameStandings": {
			"roster": [{ "id": "membership-1", "firstName": "Sam", "lastName": "Lee", "picture": null }],
			"scores": {
				"waveId": "december",
				"runs": [{ "participantId": "membership-1", "waveId": "december", "obstacleCount": 0 }]
			}
		}
	}
}
```

The equivalent projected item is `"gameStandings":{"rows":[{"participantId":"membership-1","displayName":"Sam Lee","bestScore":0,"isCurrentUser":true}]}`. The projection must start with the **complete visible eligible roster**; filter accepted `showcase-run` activities to this wave before taking `MAX(obstacleCount.obj.value)`. Left join on a common stable key. Raw activity summaries use user IDs; do not join them directly to membership IDs, match by names, or expose private raw activities to the iframe. Map IDs inside the authorized host projection. Prefer aggregated `rows` to transferring run histories. An absent matching score is JSON `null`, not `0`. The optional current-user flag is determined by the authenticated host.

Core's members route calls `findParticipantGroups` and `findVisibleGroupMembers`. On the group's holding grant `exposeGroupMemberships` to its viewers (same group, or `betweenGroup` access where appropriate). The query filters active participants and excludes ghosts. An ungranted roster may return `[]` rather than a permission error; verify with an actual eligible participant. No tenant roster grants, projection URLs, or slugs are provisioned by this repository.

Each `INPUT_COLLECTIONS` is a **full replacement**. Even `{}` is meaningful. Omit an item or return an invalid/cleared end to hide its countdown; use `rows: []` for a visible empty leaderboard. Ranked scores use competition ranking, e.g. `9,9,0,null` gives `1,1,3,null`. Name then stable ID breaks ties. The `You` treatment appears only if the host supplies it.

## Writes and receipts

Hop installs its listener before `IFRAME_READY`. The external page resolves all configured inputs and sends `INPUT_COLLECTIONS` even when empty. The task prepares all inputs then posts `TASK` followed by `INPUT_COLLECTIONS`. Hop does not guess from a timeout that an embedded page is standalone. It accepts the first play once collections arrive or a valid task lock makes the mode final; later host snapshots can update the start page during a run.

On collision the run latches the score and emits a create (no activity `id`, no operation field). For example:

```json
{
	"type": "SILENT_ACTIVITY",
	"requestId": "a06d0e5c-b416-47b1-9bdb-a93004477580",
	"data": {
		"template": "showcase-run",
		"start": "2026-12-06T22:59:58.000Z",
		"end": "2026-12-06T23:00:01.000Z",
		"properties": [{ "template": "obstacleCount", "obj": { "value": 9 } }]
	}
}
```

The JSON Schema for the `obstacleCount` **property `obj`** is `{"type":"object","properties":{"value":{"type":"integer","minimum":0}},"required":["value"],"additionalProperties":false}`. No participant/provider identity is minted in Hop. Core validates `activityCreateSchema`, selects a trusted provider and supplies task-selected properties where applicable. Configure the task so those properties do not conflict with `obstacleCount`.

On confirmed commit the host must reply to the exact iframe origin:

```json
{
	"type": "ACTIVITY_RESULT",
	"requestId": "a06d0e5c-b416-47b1-9bdb-a93004477580",
	"data": { "operation": "create", "success": true, "id": "<committed-activity-id>" }
}
```

Use `success:false` on rejection. Each collision has a separate request ID and receipt, so an older reply cannot change the active run. Hop never retries an uncertain create, ignores unknown/expired replies, and closes pending receipts after 30 seconds or on unmount. Hop repeats `IFRAME_READY` until the initial collections arrive, not as a standings refresh request.

## Host changes for live results

This checkout's `external-page/Page.svelte` resolves on mount and deduplicates delivery by `postedAppPageId`. `tasks/TaskWidget.svelte` resolves during task preparation and deduplicates by `postedTaskId`. Both guard against concurrent submissions and neither sends a correlated commit reply. A second ready signal cannot refresh their snapshots. Page/task iframe permission attributes in the inspected working copy include local changes; verify the deployed revision.

Before live use, implement or deploy the following **in the host**:

1. Check iframe source and origin, retain each request ID, and queue concurrent writes rather than dropping a new collision while another save is pending. Echo `ACTIVITY_RESULT` for that request after persistence, with the committed ID from the POST result (`self.id` for a server activity). Do not acknowledge mere receipt, non-persistence, or an offline evaluation as a committed server run. Keep the iframe open, including any task gateway/completion handling that would otherwise close it.
2. After a successful commit, re-evaluate inputs for that same page/task and POST **a fresh `INPUT_COLLECTIONS` message** to the existing iframe via `postMessage`. On the external page separate fetching from the initial `postedAppPageId` guard; on the task re-run input resolution without entering the loading screen or being suppressed by `postedTaskId`. Do not navigate or recreate the iframe. Publish a complete fresh snapshot; serialize refreshes or discard superseded responses. Rejects/timeouts must leave the last accepted snapshot intact.
3. In the deployed tenant, verify authenticated roster visibility, both projections, provider and property slugs, zero-point acceptance, wave-boundary policy, two rapid replays, receipt IDs, and visible standings refresh without reload. Hop's cross-origin fixture exercises the **intended** acknowledgement/push protocol; it is not evidence that the deployed Core host supports it.

### Trace and local checks

The Alez references were `src/lib/gamebus.ts`, `src/routes/+layout.svelte`, `GAMEBUS_INTEGRATION.md`, and `tests/steps/gamebus.ts`: ready ordering, exact sender validation, mount cleanup, request IDs, timeout, and the second-origin fixture. Hop uses per-run creates rather than Alez's create/update queue. In Core the `/embed/self/task` route is the demo **child**, not the writer; the actual writers and resolver are identified above, with the page resolver in `menu/resolve-menu-items.ts`. `skill-leaderboard/Page.svelte` and its Item children informed the compact rank/name/score rows and optional current-user treatment.

From the Hop checkout, `node --test scripts/host.test.mjs` covers the pure adapter and correlated bridge receipts (Node 22.18+). Run `npm run test:e2e` for the iframe fixture; these tests do not contact a tenant or grant real microphone access.
