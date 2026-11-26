# Implementation brief for Codex · Hop

Build **Hop**, an infinite desert runner inspired by Chrome’s offline dinosaur game. A friendly dinosaur runs toward cacti of varying heights. The player jumps using keyboard/touch or a clap picked up by the device microphone, depending on the configured mode. Each cleared cactus earns one point. A collision ends the run, sends one silent result when embedded in GameBus, and returns the player to the start page. **Play again** starts a fresh run at zero.

## Begin with the working Alez implementation

Build in the Hop checkout. Read its project instructions and use the following local sources before choosing dependencies or designing the bridge. The attached `home-workout-codex-brief(1).md` provides the project conventions. The implemented Alez app and its `GAMEBUS_INTEGRATION.md` provide the working integration.

| Source on the development Mac | What to reuse or verify |
| --- | --- |
| `/Users/raoulnuijten/git/GameBus/allez.gamebus.eu/` | Trace a working session from iframe initialization to an acknowledged activity. Reuse the bridge, origin checks, configuration parsing patterns, permission, interruption and cleanup patterns, localization, static-build setup and test harness wherever they fit. Trace their call sites and tests before porting them. |
| `/Users/raoulnuijten/git/evolyn.club/core/src/routes/(app)/(public)/(3-mission-module)/embed/self/task/` | Read the task host and follow its imports. Verify message directions, task configuration, how named input collections and their individual items are resolved, the silent-create envelope, request correlation and acknowledgement. |
| `/Users/raoulnuijten/git/evolyn.club/core/` | Find the external-page host and shared iframe code by searching for `IFRAME_READY`, `INPUT_COLLECTIONS`, `SILENT_ACTIVITY` and `ACTIVITY_RESULT`. Trace first delivery and refresh after a committed write for both pages and tasks. |
| `/Users/raoulnuijten/git/evolyn.club/core/src/lib/components/app/pages/skill-leaderboard/Page.svelte` | Inspect the rendered rows and their child components. Match the rank, participant and score columns, spacing, current-player treatment where supported, and small-screen behavior. Hop takes its data from the embed. |

Follow Alez’s Svelte 5, SvelteKit, TypeScript, shadcn-svelte, Paraglide English/Dutch, npm and `adapter-static` conventions. Keep Hop independently buildable from its own checkout. Serve the production build under a GitHub Pages repository subpath and resolve sprites and the audio worklet module through the same base-path handling as Alez.

## What the player sees

1. **Start page.** At the top, show **Wave ends in** when GameBus supplies the current wave’s end. Below it, show Hop, the active control and a prominent **Play** button. Show the mode picker when the player can choose. In clap mode, show “Clap near your microphone to jump” before the player presses Play. Place the leaderboard on this page as soon as its collection arrives.
2. **During a run.** Show the dinosaur, approaching cacti, the ground line and a legible current score starting at `0`. The first obstacle must leave enough time to react. Keep the playfield usable in portrait, landscape and a narrow GameBus iframe.
3. **After a collision.** Freeze the final score and show the same start page immediately, inside the iframe. Display **Last run** with the obstacle count, including zero, a large **Play again** button, the leaderboard and the optional countdown. Move keyboard focus to Play again and require a fresh activation to restart. The player can restart while the previous result awaits acknowledgement.
4. **Language and accessibility.** Localize instructions, scores, standings, microphone status and permission errors, countdown units and accessible names in English and Dutch. Use real buttons and a semantic list or table for the standings. Keep score and result text accessible outside the canvas. Announce the final result once and keep per-frame changes and countdown ticks quiet for screen readers.

## Runner and artwork

Use a time-based simulation with fixed physics steps, a monotonic clock and one animation loop per active run. Give both input modes the same jump arc, hitboxes, obstacle sequence rules and scoring. Accept one jump from the ground. Holding a key or sending more jump requests in mid-air cannot extend a jump. On backgrounding, suspend the simulation and clear queued inputs. Resume from the saved position so a hidden tab cannot advance past a cactus.

Give each foreground cactus an identity and a scored flag. Award one point when its trailing edge clears the dinosaur’s hitbox after a collision-free pass. Resolve collision before awarding a point in the same step. Check the path travelled within a step or use sufficiently small steps to catch narrow cacti at maximum speed. Bound cactus heights and spacing so every generated obstacle is clearable, including the landing and reaction time needed for the next clap. Reset the score, obstacles, dinosaur, input state and clock on replay.

Use the supplied artwork as visual references. `background-desert-scene.jpg` suggests pale blue sky, warm mesas, sandy ground and rocky foreground. Keep scenery cacti visually distinct from the moving, collidable cacti in the play lane. `dinousaur-character.svg` and `dinousaur-character.png` provide the friendly teal dinosaur and its poses. Pick or adapt individual poses for the running cycle and jump, align their feet to a common baseline, and fit the collision shape to the body. Preserve the silhouette at phone size. Reduce decorative parallax and animation for reduced-motion preferences.

## Jump modes and configuration

Use one configuration field, `inputMode`, with the values `tap` and `clap`. Resolve it in this order on the start page. The task field and collection item below are Hop configuration choices within the Alez embed pattern.

| Priority | Source | Player control |
| --- | --- | --- |
| 1 | Embedded task’s `TASK.data.configuration.inputMode` | A valid GameBus value locks the mode. |
| 2 | `INPUT_COLLECTIONS.data.hop.settings.inputMode` for a page or task | A valid GameBus value locks the mode when the task supplies none. |
| 3 | Link such as `?inputMode=clap` | Preselect this mode. The player may change it before playing. |
| 4 | Built-in default `tap` | The player may choose either mode before playing. |

For example, this task prescribes tap even when the collection example below prescribes clap.

```json
{ "type": "TASK", "data": { "configuration": { "inputMode": "tap" } } }
```

Pages receive no `TASK`. Handle missing and null fields independently. An unsupported value gives a localized configuration hint and falls through to the next valid source. Apply host precedence regardless of message order. Use Core’s actual initialization lifecycle for the first play and allow optional display collections to arrive later. Capture one mode per run. A later configuration change takes effect on the start page for the next run.

**Tap.** Space, Arrow Up or a tap on the playfield issues one jump request. Ignore key repeat and duplicate pointer events. Suppress page scrolling for the active game controls while preserving normal navigation and button activation on the start page. A tap on Play or Play again starts the run with the dinosaur grounded. Tap mode starts immediately and requests no media permissions.

**Clap.** Use native Web Audio and a small `AudioWorklet`. Clap detection adds zero third-party dependencies and requires no model download. From the Play or Play again gesture, create or resume an `AudioContext` and request `navigator.mediaDevices.getUserMedia({ audio: true, video: false })`. Load the worklet from Hop’s own static assets and connect the microphone to it with silent output. Establish the room’s background level before starting the runner. Keyboard and touch can activate interface buttons in clap mode. Only an acoustic clap event can request a jump. [Web Audio worklets](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)

**Recognize one clap.** In the worklet, accumulate short windows across callbacks using the actual sample rate. Start with 20 ms windows and tune on real devices.

1. Measure the energy in each window. Keep the previous window’s energy and a slowly adapting estimate of the room’s background level.
2. When armed, detect a sharp rise over the preceding window that also clears the background level by a tuned margin and exceeds a small absolute minimum. Issue one `clap` event immediately at onset. The run accepts it only while the dinosaur is grounded and discards it in mid-air.
3. Rearm only after the level has fallen below a lower release threshold **and** a short cooldown has elapsed. Start with 200 ms. A ringing clap or sustained sound should produce no repeat events, even across several cooldowns. Measure elapsed time from the audio samples processed.

Process microphone samples in memory and discard each window after analysis. Send only the detected event to the game loop. GameBus receives the normal result on collision. A nearby player’s clap can also trigger the detector.

**Interruption and cleanup.** If microphone access is denied, the device is unavailable or the worklet fails to start, keep the start page usable and show a localized reason and Retry. Offer tap as an explicit choice only when the mode is unlocked. Pause an active run if capture is interrupted or the tab is hidden. On resume, establish a fresh background level and wait for a new onset. On collision, mode exit or navigation, stop all media tracks, disconnect the nodes and close the run’s audio context. Discard late events and release streams whose permission request resolves after that run has ended.

**GameBus microphone permission.** Serve Hop over HTTPS. For each external page or embedded task that offers clap mode, delegate `allow="microphone"` on the iframe and ensure the parent’s Permissions Policy permits the deployed Hop origin. Selecting tap still makes zero microphone requests. [Browser microphone permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia#privacy_and_security)

## GameBus input collections

Configure Hop as either an external page or an embedded task. Use the showcase collection names **`showcaseWave`** and **`gameStandings`**. Both are independent optional inputs. The following is a proposed Hop projection for the collection items. Verify the actual item keys and response wrappers against the Core resolver. Adapt the values at the bridge boundary and document a real host example in Hop’s integration guide.

```json
{
  "type": "INPUT_COLLECTIONS",
  "data": {
    "hop": { "settings": { "inputMode": "clap" } },
    "showcaseWave": { "current": { "end": "2026-12-07T00:00:00+01:00" } },
    "gameStandings": {
      "rows": [
        { "participantId": 101, "displayName": "Sam", "bestScore": 9 },
        { "participantId": 102, "displayName": "Noor", "bestScore": 9 },
        { "participantId": 103, "displayName": "Bo", "bestScore": 0 },
        { "participantId": 104, "displayName": "Alex", "bestScore": null }
      ]
    }
  }
}
```

**Current wave.** Configure a participant-readable collection item returning the current wave’s exclusive end as an instant with a timezone. Each tick derives the time remaining from that instant and the current wall clock. Recalculate when the tab resumes or the host supplies a revised end. At expiry show zero. A run in progress continues to collision and submits its usual result. GameBus decides whether it qualifies. A missing, cleared or invalid end hides the entire countdown. The example date is fixture data.

**Standings.** On the host, start with the complete visible roster of the eligible **Onboarded** group. The showcase specifies `/api/groups/onboarded/members` as its roster source. Verify this route and the group’s membership-visibility grant in Core when configuring the collection. Left join each participant’s highest accepted Hop run score in the **current wave**, matching by stable participant ID. Include runs from both input modes. Preserve `null` when no matching run exists. Configure the collection to deliver these rows, or use the equivalent roster and score items supported by Core and perform the same join in the adapter. Hop reads standings and wave data exclusively from its parent’s input collections.

Rank scored rows by descending numeric score using competition ranks. In the fixture Sam and Noor share rank 1, Bo ranks 3 with a real score of 0, and Alex appears last with “—” for rank and score. Order ties deterministically by display name and then ID. A player with runs of 4, 9 and 6 has a best score of **9**. Exclude other waves and ineligible players from the aggregation, even if they have higher scores. Hide the board when the collection is absent. A supplied empty roster shows a localized empty state. A roster consisting entirely of first-time players still shows every member. Accept collection updates on the start page and while playing so the next restart uses the newest standings.

## One silent activity per finished run

Install the parent-message listener before announcing `IFRAME_READY`. Follow Alez’s `postMessage` bridge. Accept messages from the trusted parent origin with `event.source === window.parent`, send to the verified target origin, and use its correlated `ACTIVITY_RESULT` contract. Configure the Hop hosting origin as an allowed provider for the run activity. Associate the template with the task when using a task embed. The host owns participant identity, wave eligibility and write authorization. Standalone play works with zero GameBus writes.

Use the showcase’s proposed `showcase-run` activity template. Confirm its registered slug in the target configuration. Use the registered obstacle-count property, proposing `obstacleCount` if one needs to be defined. Its `obj` contains a nonnegative integer `value`. An example property entry for nine cleared cacti is `{"template":"obstacleCount","obj":{"value":9}}`. Use the actual Alez/Core create envelope and correlation fields around this entry. Where the contract carries timestamps or wave context, use the run’s actual start, collision time and original wave so GameBus can assess a run spanning the deadline.

1. On the first collision, mark the run finished synchronously, snapshot its score and latch its submission. Send exactly one `SILENT_ACTIVITY` **create** for that run, including a zero-point run. Start, individual jumps, cleared cacti, expiry of the countdown, page exit and Play again emit zero writes of their own.
2. Render the start page immediately. Match the acknowledgement and committed activity ID to the original request even if the next run has already started. On rejection or timeout, stop reporting that run. Keep the UI playable and the latest host-provided standings visible. Replaying, remounting, duplicate collisions and late replies must never create a second copy of a result.
3. On confirmed commit, use the refresh mechanism verified in Core to obtain updated `gameStandings` through `INPUT_COLLECTIONS`. Display the host’s accepted standings. If the current host only delivers collections on initial load, specify the exact host configuration or change required to re-evaluate standings and push them to the open iframe. Identify that prerequisite in the handoff and distinguish a fixture-tested refresh from one verified against Core.

## Browser acceptance and handoff

Deliver executable Gherkin `.feature` files with TypeScript steps using Alez’s Playwright-BDD setup. Use `defineBddConfig()`, its returned `testDir`, `createBdd()` and an npm `test:e2e` script that runs `bddgen && playwright test`. Serve the built static app under a repository subpath. Drive the real simulation with a controllable clock and seeded obstacles. Feed deterministic PCM audio fixtures through the production clap detector at 44.1 and 48 kHz. Exercise the actual worklet with a controlled audio source in the browser suite so it can run without microphone hardware. Use a test parent on a second origin to embed Hop in a real iframe and exchange messages using the verified GameBus protocol. [Playwright-BDD](https://vitalets.github.io/playwright-bdd/)

| Area | Acceptance cases |
| --- | --- |
| Game loop | Clear short and tall cacti, award once per clear, hit the first cactus for zero, and collide after several clears. Check pause/resume, held keys, airborne inputs and replay at zero. |
| Exclusive controls | Space, Arrow Up and touch work in tap mode with zero media requests. In clap mode, these inputs operate buttons and produce zero jumps on the playfield. Test microphone denial, blocked iframe delegation, retry with a locked mode, capture interruption, cleanup on collision/exit and a stale event after replay. |
| Acoustic detection | Count one event for a clap with a reverberant tail and two for distinct claps separated by quiet and the cooldown. Silence gives zero events. A sustained 1 kHz tone gives zero repeated events across several cooldowns. Test soft and loud claps against different room noise levels. Assert detector event counts as well as visible jumps, so the airborne rule cannot mask double detections. |
| Configuration | Exercise standalone, external-page and task entry. Test host locks, editable URL defaults, missing/invalid values and a task arriving before or after collections. A wave-only or standings-only payload must still render its own feature. |
| Standings and countdown | Cover 4/9/6, tied first place, a scored zero, an unplayed participant, an ineligible participant and another wave’s score. Advance a fake wall clock to the exclusive end during play, then collide. Verify countdown removal, revised end time and post-commit standings updates. |
| Silent reporting | Capture actual iframe messages. Check one create per collision, two separate runs with separate results, rapid replay before acknowledgement, duplicate collision callbacks, rejection, timeout and an out-of-order acknowledgement. An untrusted source cannot configure Hop or acknowledge a result. |
| Build and devices | Check both languages, phone-sized touch layout, desktop keyboard play and worklet loading under the repository subpath. On representative phone and desktop hardware where available, measure missed claps, false jumps and clap-to-jump latency. Try speech, keyboard noise and desk taps. With two devices running side by side, clap near one and record whether both dinosaurs jump. Distinguish real-device observations, fixture results and any device checks still pending. |

```gherkin
Feature: Replay while GameBus records a run
  Scenario: A late acknowledgement belongs to the finished run
    Given Hop is embedded with tap mode locked by GameBus
    When I clear 4 cacti and hit the next cactus
    Then the start page shows a last run of 4
    And GameBus receives one silent create with an obstacle count of 4
    When I select "Play again" before GameBus acknowledges the result
    Then my new run starts at 0
    When GameBus acknowledges the previous run and supplies updated standings
    Then my current run still has a score of 0
    And GameBus has received only one silent create
```

Include a Hop-specific `GAMEBUS_INTEGRATION.md` with copyable page and task setups, the resolved collection keys and payloads, the activity/property schemas and provider configuration, microphone delegation for clap mode, and the verified standings refresh behavior. At handoff, identify the Alez modules reused and the Core handlers checked. Report the build and test commands run, their results, and any remaining deployment or real-microphone verification.
