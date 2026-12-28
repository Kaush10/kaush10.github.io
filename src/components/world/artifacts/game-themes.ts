/** Time constant of a fade. A theme is 95% in or out after 200 ms. */
const FADE = 0.067;
/** By now a fade is down 60 dB and its source can stop. */
const FADED = FADE * 7;
const HOVER_MS = 100;
/** Clips are mastered at full level. This plays on hover, so keep it in the background. */
const LEVEL = 0.35;

function build(context: AudioContext) {
  const master = context.createGain();
  master.gain.value = LEVEL;
  master.connect(context.destination);
  return { context, master };
}
type Rig = ReturnType<typeof build>;

/** One looping clip with its own fader, so that two can cross. Returns the fade out. */
function play({ context, master }: Rig, clip: AudioBuffer) {
  const fader = context.createGain();
  fader.gain.setValueAtTime(0, context.currentTime);
  fader.gain.setTargetAtTime(1, context.currentTime, FADE);
  fader.connect(master);
  const source = context.createBufferSource();
  source.buffer = clip;
  source.loop = true;
  source.connect(fader);
  source.onended = () => {
    source.disconnect();
    fader.disconnect();
  };
  source.start();
  return () => {
    fader.gain.setTargetAtTime(0, context.currentTime, FADE);
    source.stop(context.currentTime + FADED);
  };
}

/** The theme that is wanted. `stop` arrives once its clip has loaded and sounds. */
type OnAir = { mark: string; request: AbortController; stop?: () => void };

export type ThemeState = {
  /** The case that is pulled out, by mark. It holds its theme until it goes back. */
  selected: string | null;
  /** The case under the pointer or focus. */
  pointed: string | null;
  /** The theme that can be heard now. */
  playing: string | null;
  muted: boolean;
};
export type GameThemes = ReturnType<typeof createGameThemes>;

/** Browsers keep a page quiet until someone has clicked, tapped or typed in it. */
const allowed = () => globalThis.navigator?.userActivation?.hasBeenActive !== false;

/**
 * Which game is selected, which is under the pointer, and which theme that puts on air. The shelf and
 * its label share one of these, so they always agree. `clips` maps a mark to an audio file.
 * A file is fetched the first time its game is pointed at. A game without one stays silent.
 */
export function createGameThemes(clips: Record<string, string>) {
  let state: ThemeState = { selected: null, pointed: null, playing: null, muted: false };
  /** The game that the pointer or focus has stayed on long enough. */
  let hovered: string | null = null;
  let settling: ReturnType<typeof setTimeout> | undefined;
  let audio: Rig | null = null;
  let broken = false;
  let current: OnAir | null = null;
  const loaded = new Map<string, AudioBuffer>();
  let finishFade: (() => void) | undefined;
  const listeners = new Set<() => void>();

  function publish(change: Partial<ThemeState> = {}) {
    const playing = current?.stop && audio?.context.state === "running" ? current.mark : null;
    const next = { ...state, playing, ...change };
    if ((Object.keys(next) as (keyof ThemeState)[]).every((key) => next[key] === state[key])) return;
    state = next;
    listeners.forEach((listener) => listener());
  }

  function close(context: AudioContext) {
    context.onstatechange = null;
    void context.close().catch(() => {});
    if (audio?.context === context) audio = null;
  }

  /** Open the audio device if the browser lets us, and wake it if it sleeps. */
  function open() {
    if (!audio && !broken && allowed()) {
      let context: AudioContext | undefined;
      try {
        context = new AudioContext();
        audio = build(context);
        audio.context.onstatechange = () => context?.state === "running" ? sync() : publish();
      } catch {
        if (context) close(context);
        broken = true;
      }
    }
    const context = audio?.context;
    if (context && context.state !== "running") void context.resume().catch(() => {
      if (audio?.context !== context || context.state === "running") return;
      stop();
      close(context);
      publish();
    });
    return audio;
  }

  function stop() {
    current?.request.abort();
    current?.stop?.();
    current = null;
  }

  async function start(rig: Rig, mine: OnAir) {
    const { mark, request: { signal } } = mine;
    try {
      let clip = loaded.get(mark);
      if (!clip) {
        const response = await fetch(clips[mark], { signal });
        if (!response.ok) {
          void response.body?.cancel().catch(() => {});
          throw new Error("Clip unavailable");
        }
        const bytes = await response.arrayBuffer();
        signal.throwIfAborted();
        clip = await rig.context.decodeAudioData(bytes);
        signal.throwIfAborted();
        loaded.set(mark, clip);
      }
      mine.stop = play(rig, clip);
    } catch {
      if (current !== mine) return;
      current = null;
      if (loaded.has(mark)) close(rig.context);
    }
    publish();
  }

  /** Put on air what the state asks for. */
  function sync() {
    const wanted = state.muted ? null : (state.selected ?? hovered);
    const mark = wanted && Object.hasOwn(clips, wanted) ? wanted : null;
    if (mark !== (current?.mark ?? null)) {
      stop();
      if (mark) {
        const rig = audio ?? open();
        if (rig?.context.state === "running") {
          current = { mark, request: new AbortController() };
          void start(rig, current);
        }
      }
    }
    publish();
  }

  function forget() {
    clearTimeout(settling);
    hovered = null;
  }

  function leave() {
    forget();
    stop();
    publish({ selected: null, pointed: null });
    if (!audio) return;
    const { context } = audio;
    audio = null;
    context.onstatechange = null;
    finishFade?.();
    const timer = setTimeout(finish, FADED * 1000);
    function finish() {
      clearTimeout(timer);
      finishFade = undefined;
      close(context);
    }
    finishFade = finish;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    state: () => state,
    /** Saved clips replace the bundled ones. A clip that is on air plays on if it is still the same file. */
    stock(next: Record<string, string>, marks?: string[]) {
      if (marks) {
        if (state.selected && !marks.includes(state.selected)) publish({ selected: null });
        if ((state.pointed && !marks.includes(state.pointed)) || (hovered && !marks.includes(hovered))) {
          forget();
          publish({ pointed: null });
        }
      }
      for (const mark of loaded.keys()) if (clips[mark] !== next[mark]) loaded.delete(mark);
      if (current && clips[current.mark] !== next[current.mark]) stop();
      clips = next;
      sync();
    },
    /** Call from a click or key event: some browsers start audio only inside one. */
    unlock() {
      if (state.muted || !Object.keys(clips).length) return;
      open();
      sync();
    },
    /** The pointer or focus is on this game. A quick sweep across the shelf plays nothing. */
    hover(mark: string | null) {
      if (mark === state.pointed) return;
      publish({ pointed: mark });
      clearTimeout(settling);
      settling = setTimeout(() => {
        hovered = mark;
        sync();
      }, HOVER_MS);
    },
    /** Pull a case out and hold its theme. The same case again, or null, puts it back and ends the theme. */
    select(mark: string | null) {
      forget();
      publish({ selected: mark === state.selected ? null : mark });
      sync();
    },
    mute(muted: boolean) {
      publish({ muted });
      sync();
    },
    /** Put everything back, fade out and give the audio device up. The next visit starts afresh. */
    leave,
    dispose() {
      leave();
      finishFade?.();
      loaded.clear();
    },
  };
}
