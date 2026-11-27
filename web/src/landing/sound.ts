// Square-wave chimes and a spoken line. Only used after the visitor turns sound on.
let ctx: AudioContext | undefined;

function notes(freqs: number[], gap: number) {
  ctx ??= new AudioContext();
  void ctx.resume();
  freqs.forEach((f, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = ctx!.currentTime + i * gap;
    osc.type = "square";
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.05, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + gap * 1.4);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + gap * 1.5);
  });
}

export const blip = () => notes([660], 0.05);
export const loot = () => notes([523, 659, 784, 1047], 0.09);

export function reveal() {
  notes([392, 370, 349, 233], 0.17);
  const line = new SpeechSynthesisUtterance("You robbed the copy.");
  line.rate = 0.9;
  line.pitch = 0.8;
  window.setTimeout(() => window.speechSynthesis?.speak(line), 650);
}

export const hush = () => window.speechSynthesis?.cancel();
