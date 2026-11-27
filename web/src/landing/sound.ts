// Synthesised chimes and a spoken line. Only used after the visitor turns sound on.
let ctx: AudioContext | undefined;
let pending: number | undefined;

function tone(freq: number, at: number, length: number, type: OscillatorType = 'square', endFreq = freq, volume = 0.05) {
  ctx ??= new AudioContext();
  void ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(endFreq, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length);
}

export const blip = () => tone(660, 0, 0.07);

/** A rising fanfare with coins pattering after it. */
export function loot() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.13));
  [1976, 2349, 1760, 2637, 2093, 2794].forEach((f, i) => tone(f, 0.42 + i * 0.07, 0.05, 'triangle'));
}

/** Timed to the picture: power cut, a falling groan, then the stamp landing with the voice after it. */
export function reveal() {
  tone(900, 0, 0.55, 'sawtooth', 60);
  [392, 370, 349].forEach((f, i) => tone(f, 0.75 + i * 0.2, 0.22));
  tone(150, 1.5, 0.35, 'square', 40, 0.12);
  const line = new SpeechSynthesisUtterance('You robbed the copy.');
  line.rate = 0.9;
  line.pitch = 0.7;
  pending = window.setTimeout(() => window.speechSynthesis?.speak(line), 1900);
}

/** Cancels a line that is playing or still waiting to play. */
export function hush() {
  window.clearTimeout(pending);
  window.speechSynthesis?.cancel();
}
