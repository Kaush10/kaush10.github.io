export type Strike = {
  /** Peak level of the whole strike, 0..1. */
  level: number;
  pan: number;
  /** Contact noise: the cap meeting the plate, or the stem meeting its top stop. */
  noise: { frequency: number; q: number; gain: number; decay: number; delay: number }[];
  /** Damped resonances of the plate and the case. `decay` is the time to fall by 60 dB. */
  tones: { frequency: number; gain: number; decay: number }[];
};

/**
 * What one key sounds like. `width` is in key units, `column` runs from -1 at the left edge to 1 at
 * the right, and `random` returns 0..1. The same key always lands close to the same voice.
 */
export function thock(width: number, column: number, down: boolean, random: () => number): Strike {
  const own = Math.sin((column * 91.7 + width * 13.3) * 7.31);
  const drift = random() * 2 - 1;
  const size = Math.log2(width);
  const pitch = (1 - 0.13 * size) * (1 + 0.04 * own + 0.012 * drift);
  const loudness = 1 + 0.05 * own + 0.05 * (random() * 2 - 1);
  const pan = column * 0.35;
  if (!down) {
    return {
      level: 0.055 * loudness,
      pan,
      noise: [{ frequency: 2700 * pitch, q: 0.9, gain: 0.8, decay: 0.014, delay: 0 }],
      tones: [
        { frequency: 390 * pitch, gain: 0.45, decay: 0.03 },
        { frequency: 262 * pitch, gain: 0.3, decay: 0.036 },
      ],
    };
  }
  const noise = [{ frequency: 1150 * pitch, q: 0.6, gain: 0.7, decay: 0.02, delay: 0 }];
  // A stabiliser wire settles just after the cap lands.
  if (width >= 2) noise.push({ frequency: 2300 * pitch, q: 1.4, gain: 0.16, decay: 0.022, delay: 0.009 });
  return {
    level: 0.145 * loudness,
    pan,
    noise,
    tones: [
      { frequency: 184 * pitch, gain: 0.6, decay: 0.088 + 0.002 * drift },
      { frequency: 268 * pitch, gain: 0.32, decay: 0.062 },
      { frequency: 392 * pitch, gain: 0.16, decay: 0.038 },
    ],
  };
}

const VOICES = 10;
const FLOOR = 0.001;

type Voice = { out: AudioNode; sources: AudioScheduledSourceNode[] };

function build(context: AudioContext) {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 8;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.08;
  // The compressor node adds make-up gain, about 5 dB at these settings. Take it back out.
  const trim = context.createGain();
  trim.gain.value = 0.56;
  compressor.connect(trim).connect(context.destination);
  const hiss = context.createBuffer(1, Math.ceil(context.sampleRate * 0.25), context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return { context, bus: compressor, hiss };
}

/** Synthesised key sounds. Silent until the first strike, and for good where WebAudio is missing. */
export function createKeySound() {
  let audio: ReturnType<typeof build> | null = null;
  let mute = false;
  const voices: Voice[] = [];

  function start({ level, pan, noise, tones }: Strike, { context, bus, hiss }: NonNullable<typeof audio>) {
    const out = context.createStereoPanner();
    out.pan.value = pan;
    out.connect(bus);
    const voice: Voice = { out, sources: [] };
    const now = context.currentTime + 0.002;
    let left = 0;
    const play = (source: AudioScheduledSourceNode, gain: number, at: number, decay: number) => {
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0, now);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(gain * level, at + 0.001);
      envelope.gain.exponentialRampToValueAtTime(gain * level * FLOOR, at + 0.001 + decay);
      envelope.connect(out);
      source.stop(at + 0.004 + decay);
      left++;
      source.onended = () => {
        source.disconnect();
        envelope.disconnect();
        if (--left) return;
        out.disconnect();
        const index = voices.indexOf(voice);
        if (index >= 0) voices.splice(index, 1);
      };
      voice.sources.push(source);
      return envelope;
    };
    for (const { frequency, gain, decay } of tones) {
      const tone = context.createOscillator();
      // The panel gives as the key lands, so each tone starts a little sharp.
      tone.frequency.setValueAtTime(frequency * 1.18, now);
      tone.frequency.exponentialRampToValueAtTime(frequency, now + 0.012);
      tone.start(now);
      tone.connect(play(tone, gain, now, decay));
    }
    for (const { frequency, q, gain, decay, delay } of noise) {
      const grain = context.createBufferSource();
      grain.buffer = hiss;
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = frequency;
      filter.Q.value = q;
      grain.start(now + delay, Math.random() * 0.18);
      grain.connect(filter).connect(play(grain, gain, now + delay, decay));
    }
    voices.push(voice);
  }

  function silence() {
    voices.length = 0;
    void audio?.context.close().catch(() => {});
    audio = null;
  }

  return {
    silence,
    /** Call from the key or pointer event itself: browsers unlock audio only on a gesture. */
    strike(strike: Strike) {
      if (mute) return;
      let context: AudioContext | undefined;
      try {
        context = audio?.context ?? new AudioContext();
        audio ??= build(context);
        if (context.state !== "running") void context.resume().catch(() => {
          if (context === audio?.context) silence();
        });
        if (voices.length >= VOICES) voices.shift()?.sources.forEach((source) => source.stop());
        start(strike, audio);
      } catch {
        if (!audio) void context?.close().catch(() => {});
        silence();
        mute = true;
      }
    },
    dispose() {
      mute = true;
      silence();
    },
  };
}
