/**
 * Offline-safe Web Audio API Reminder Jingle Synthesizer.
 * Plays a warm, crisp 4-note ascending chime (C5 -> E5 -> G5 -> C6)
 * with harmonic shimmer and smooth exponential decay — no external audio files needed.
 */

let sharedAudioCtx: AudioContext | null = null;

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
 * Plays a pleasant, distinctive reminder chime jingle.
 * Returns true if audio playback was scheduled, false if Web Audio is unavailable.
 */
export function playReminderJingle(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime + 0.02;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.24, now);
    masterGain.connect(ctx.destination);

    // Warm C-major 9th bell motif (two gentle phrases)
    const notes: Array<{ freq: number; start: number; duration: number; gain: number }> = [
      { freq: 523.25, start: 0.0, duration: 0.34, gain: 0.55 },   // C5
      { freq: 659.25, start: 0.13, duration: 0.34, gain: 0.6 },   // E5
      { freq: 783.99, start: 0.26, duration: 0.38, gain: 0.65 },  // G5
      { freq: 1046.5, start: 0.40, duration: 0.72, gain: 0.75 },  // C6
      { freq: 1174.66, start: 0.56, duration: 0.65, gain: 0.35 }, // D6 warm shimmer
      { freq: 1046.5, start: 0.70, duration: 0.85, gain: 0.55 },  // C6 resolve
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

      // Gentle triangle overtone for bell clarity
      const oscHarmonic = ctx.createOscillator();
      const gainHarmonic = ctx.createGain();
      oscHarmonic.type = 'triangle';
      oscHarmonic.frequency.setValueAtTime(note.freq * 2, startTime);

      gainHarmonic.gain.setValueAtTime(0.0001, startTime);
      gainHarmonic.gain.linearRampToValueAtTime(note.gain * 0.18, startTime + 0.012);
      gainHarmonic.gain.exponentialRampToValueAtTime(0.0001, startTime + note.duration * 0.65);

      oscHarmonic.connect(gainHarmonic);
      gainHarmonic.connect(masterGain);
      oscHarmonic.start(startTime);
      oscHarmonic.stop(endTime + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}
