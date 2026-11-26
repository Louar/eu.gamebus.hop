import { asset } from '$app/paths';

export type AudioIssue = 'denied' | 'unavailable' | 'worklet';

interface CaptureEvents {
	onReady(): void;
	onClap(): void;
	onInterrupted(): void;
	onError(issue: AudioIssue): void;
}

/** Call from Play/Resume, never from component initialization. Each call owns its graph. */
export function startClapCapture(events: CaptureEvents) {
	let stopped = false;
	let ready = false;
	let ctx: AudioContext | undefined;
	let stream: MediaStream | undefined;
	let source: MediaStreamAudioSourceNode | undefined;
	let detector: AudioWorkletNode | undefined;
	const listeners = new AbortController();

	function stop() {
		if (stopped) return;
		stopped = true;
		listeners.abort();
		if (detector) {
			detector.port.onmessage = null;
			detector.port.close();
			detector.disconnect();
		}
		source?.disconnect();
		stream?.getTracks().forEach((track) => track.stop());
		if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
	}

	function interrupt() {
		if (stopped) return;
		stop();
		events.onInterrupted();
	}

	function fail(issue: AudioIssue) {
		if (stopped) return;
		stop();
		events.onError(issue);
	}

	async function start() {
		let issue: AudioIssue = 'unavailable';
		try {
			if (!navigator.mediaDevices?.getUserMedia) throw new Error('No capture API');
			ctx = new AudioContext();
			if (!ctx.audioWorklet) {
				issue = 'worklet';
				throw new Error('No worklet API');
			}
			// Start both privileged operations in the activation turn. If resume fails
			// first, a later permission grant still needs to release its own tracks.
			await Promise.all([
				ctx.resume(),
				navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then((media) => {
					if (stopped) media.getTracks().forEach((track) => track.stop());
					else {
						stream = media;
						const track = media.getAudioTracks()[0];
						if (!track || track.readyState === 'ended') throw new Error('No live audio track');
						track.addEventListener('ended', interrupt, { signal: listeners.signal });
						track.addEventListener('mute', interrupt, { signal: listeners.signal });
					}
				})
			]);
			if (stopped || !stream) return;
			const check = () => {
				if (ctx?.state !== 'running') interrupt();
			};
			ctx.addEventListener('statechange', check, { signal: listeners.signal });
			check();
			if (stopped) return;
			issue = 'worklet';
			await ctx.audioWorklet.addModule(asset('audio/clap-worklet.js'));
			if (stopped) return;
			detector = new AudioWorkletNode(ctx, 'hop-clap', {
				channelCount: 1,
				channelCountMode: 'explicit'
			});
			detector.addEventListener('processorerror', () => (ready ? interrupt() : fail('worklet')), {
				signal: listeners.signal
			});
			detector.port.onmessage = ({ data }) => {
				if (stopped) return;
				if (data === 'ready' && !ready) {
					ready = true;
					events.onReady();
				} else if (data === 'clap' && ready) events.onClap();
			};
			source = ctx.createMediaStreamSource(stream);
			source.connect(detector);
			// The worklet never writes output samples; destination receives only silence.
			detector.connect(ctx.destination);
		} catch (error) {
			fail(
				error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)
					? 'denied'
					: issue
			);
		}
	}

	void start();
	return { stop };
}
