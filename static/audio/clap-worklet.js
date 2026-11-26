/* global AudioWorkletProcessor, sampleRate, registerProcessor */
class HopClap extends AudioWorkletProcessor {
	constructor() {
		super();
		this.size = Math.round(sampleRate * 0.02);
		this.cooldown = Math.ceil(sampleRate * 0.2);
		this.count = this.energy = this.elapsed = this.previous = this.floor = 0;
		this.warmup = 20;
		this.armed = true;
	}

	process(inputs) {
		const samples = inputs[0]?.[0];
		if (!samples) return true;
		for (let i = 0; i < samples.length; i++) {
			this.energy += samples[i] * samples[i];
			if (++this.count !== this.size) continue;
			const rms = Math.sqrt(this.energy / this.size);
			this.count = this.energy = 0;
			this.elapsed += this.size;
			if (this.warmup) {
				this.floor += (rms - this.floor) / (21 - this.warmup);
				if (!--this.warmup) this.port.postMessage('ready');
			} else if (this.armed && rms > Math.max(0.018, this.floor * 3.2, this.previous * 2.1)) {
				this.armed = false;
				this.elapsed = 0;
				this.port.postMessage('clap');
			} else {
				if (rms < Math.max(0.01, this.floor * 1.65) && this.elapsed >= this.cooldown) this.armed = true;
				// Don't adapt to ringing or sustained tones while latched.
				if (this.armed) this.floor += 0.025 * (rms - this.floor);
			}
			this.previous = rms;
		}
		return true;
	}
}

registerProcessor('hop-clap', HopClap);
