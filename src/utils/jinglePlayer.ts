/**
 * Offline-safe Web Audio API Reminder Jingle Synthesizer & Continuous Loop Controller.
 * Plays a warm, crisp ascending C-major chime (C5 -> E5 -> G5 -> C6 -> D6 -> C6)
 * on a continuous loop until the user explicitly acknowledges the reminder.
 */

export const JINGLE_LOOP_INTERVAL_MS = 2800;

let sharedAudioCtx: AudioContext | null = null;
let activeMasterGain: GainNode | null = null;
let activeOscillators: OscillatorNode[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on the first user gesture so scheduled reminder chimes
 * can play automatically in Chromium / Electron without autoplay blocks.
 */
export function primeJingleAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
}

/**
 * Smoothly silences any currently sounding chime notes without audio pops.
 */
export function stopActiveJingleSound(): void {
  const ctx = sharedAudioCtx;
  const gainNode = activeMasterGain;
  const oscillators = activeOscillators;

  activeMasterGain = null;
  activeOscillators = [];

  if (ctx && gainNode) {
    try {
      const now = ctx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(Math.max(gainNode.gain.value, 0.0001), now);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    } catch {
      // Ignore gain ramp errors on closed context
    }
  }

  for (const osc of oscillators) {
    try {
      osc.stop(ctx ? ctx.currentTime + 0.07 : 0);
    } catch {
      // Oscillator may already have finished
    }
  }
}

/**
 * Plays a single pass of the distinctive reminder chime jingle.
 * Returns true if audio playback was scheduled, false if Web Audio is unavailable.
 */
export function playReminderJingle(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    stopActiveJingleSound();

    const now = ctx.currentTime + 0.02;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.24, now);
    masterGain.connect(ctx.destination);

    const spawnedOscillators: OscillatorNode[] = [];

    // Warm C-major 9th bell motif (two gentle phrases, ~1.55s total)
    const notes: Array<{
      freq: number;
      start: number;
      duration: number;
      gain: number;
    }> = [
      { freq: 523.25, start: 0.0, duration: 0.34, gain: 0.55 },   // C5
      { freq: 659.25, start: 0.13, duration: 0.34, gain: 0.6 },   // E5
      { freq: 783.99, start: 0.26, duration: 0.38, gain: 0.65 },  // G5
      { freq: 1046.5, start: 0.4, duration: 0.72, gain: 0.75 },   // C6
      { freq: 1174.66, start: 0.56, duration: 0.65, gain: 0.35 }, // D6 warm shimmer
      { freq: 1046.5, start: 0.7, duration: 0.85, gain: 0.55 },   // C6 resolve
    ];

    for (const note of notes) {
      const startTime = now + note.start;
      const endTime = startTime + note.duration;

      // Primary warm sine tone
      const oscMain = ctx.createOscillator();
      const gainMain = ctx.createGain();
      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(note.freq, startTime);

      gainMain.gain.setValueAtTime(0.0001, startTime);
      gainMain.gain.linearRampToValueAtTime(note.gain, startTime + 0.018);
      gainMain.gain.exponentialRampToValueAtTime(0.0001, endTime);

      oscMain.connect(gainMain);
      gainMain.connect(masterGain);
      oscMain.start(startTime);
      oscMain.stop(endTime + 0.02);
      spawnedOscillators.push(oscMain);

      // Gentle triangle overtone for bell clarity
      const oscHarmonic = ctx.createOscillator();
      const gainHarmonic = ctx.createGain();
      oscHarmonic.type = 'triangle';
      oscHarmonic.frequency.setValueAtTime(note.freq * 2, startTime);

      gainHarmonic.gain.setValueAtTime(0.0001, startTime);
      gainHarmonic.gain.linearRampToValueAtTime(
        note.gain * 0.18,
        startTime + 0.012,
      );
      gainHarmonic.gain.exponentialRampToValueAtTime(
        0.0001,
        startTime + note.duration * 0.65,
      );

      oscHarmonic.connect(gainHarmonic);
      gainHarmonic.connect(masterGain);
      oscHarmonic.start(startTime);
      oscHarmonic.stop(endTime + 0.02);
      spawnedOscillators.push(oscHarmonic);
    }

    activeMasterGain = masterGain;
    activeOscillators = spawnedOscillators;

    return true;
  } catch {
    return false;
  }
}

export interface JingleLoopTimerApi {
  setInterval: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearInterval: (id: ReturnType<typeof setInterval>) => void;
}

export interface JingleLoopController {
  start: () => void;
  stop: () => void;
  isActive: () => boolean;
}

/**
 * Pure, testable loop controller that plays the reminder chime immediately
 * and repeats continuously on an interval until stop() is called.
 */
export function createJingleLoopController(options: {
  playOnce: () => void;
  stopAudio: () => void;
  intervalMs?: number;
  timers?: JingleLoopTimerApi;
}): JingleLoopController {
  const intervalMs = options.intervalMs ?? JINGLE_LOOP_INTERVAL_MS;
  const timers: JingleLoopTimerApi = options.timers ?? {
    setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
    clearInterval: (id) => globalThis.clearInterval(id),
  };

  let intervalId: ReturnType<typeof setInterval> | null = null;

  return {
    start() {
      if (intervalId !== null) return;
      options.playOnce();
      intervalId = timers.setInterval(() => {
        options.playOnce();
      }, intervalMs);
    },
    stop() {
      if (intervalId !== null) {
        timers.clearInterval(intervalId);
        intervalId = null;
      }
      options.stopAudio();
    },
    isActive() {
      return intervalId !== null;
    },
  };
}

const defaultLoopController = createJingleLoopController({
  playOnce: () => {
    playReminderJingle();
  },
  stopAudio: () => {
    stopActiveJingleSound();
  },
});

export function startReminderJingleLoop(): void {
  defaultLoopController.start();
}

export function stopReminderJingleLoop(): void {
  defaultLoopController.stop();
}

export function isReminderJingleLoopActive(): boolean {
  return defaultLoopController.isActive();
}
