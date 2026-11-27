// Injectable clock so the 14:30 live-window pause is testable without waiting.
//
// ATTACKER_FAKENOW (ISO or epoch ms) pins where the clock starts; ATTACKER_CLOCK_SPEED
// multiplies elapsed real time, so `FAKENOW=14:29 SPEED=60` crosses 14:30 after one
// real minute. Without both, this is just Date.now().
export function makeClock(overrides = {}) {
  const fakeNow = overrides.fakeNow ?? process.env.ATTACKER_FAKENOW;
  const speed = Number(overrides.speed ?? process.env.ATTACKER_CLOCK_SPEED ?? 1) || 1;
  const realStart = Date.now();
  const fakeStart = fakeNow ? (Number.isFinite(Date.parse(fakeNow)) ? Date.parse(fakeNow) : Number(fakeNow)) : realStart;
  const now = () => fakeStart + (Date.now() - realStart) * speed;
  return {
    speed,
    now,
    // The room owns the board from 14:30 local (Stockholm) to the 19:00 deadline.
    isLiveWindow: (t) => {
      const d = new Date(t ?? now());
      return d.getHours() > 14 || (d.getHours() === 14 && d.getMinutes() >= 30);
    },
  };
}

export function fmtClock(t) {
  return new Date(t).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" });
}
