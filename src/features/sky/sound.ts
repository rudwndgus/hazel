let ctx: AudioContext | undefined;
export function quiet() {
  if (ctx) {
    void ctx.close();
    ctx = undefined;
  }
}
export function prime() {
  if (
    localStorage.getItem("sky-sound") === "1" &&
    window.AudioContext &&
    !document.hidden
  ) {
    ctx ??= new AudioContext();
    void ctx.resume();
  }
}
export function sound(kind: string) {
  if (
    localStorage.getItem("sky-sound") !== "1" ||
    !window.AudioContext ||
    document.hidden
  )
    return;
  prime();
  const a = ctx!,
    base = a.currentTime;
  function bell(t: number, f: number) {
    t += base;
    const o = a.createOscillator(),
      g = a.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.033, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 1);
  }
  if (kind === "draw") {
    [523, 659, 784, 988, 1046].forEach((f, i) =>
      bell([0.46, 1.18, 1.92, 2.7, 3.72][i], f),
    );
    return;
  }
  if (kind === "send") bell(3.4, 880);
  for (const t of kind === "send"
    ? [0, 0.62, 1.24, 1.77, 2.18, 2.7, 3.48]
    : [0.84, 1.51, 2.12, 2.76, 3.24]) {
    const n = a.createBufferSource(),
      b = a.createBuffer(
        1,
        a.sampleRate * (t > 3.4 ? 0.72 : 0.19),
        a.sampleRate,
      ),
      g = a.createGain(),
      f = a.createBiquadFilter();
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++)
      d[i] = (Math.random() - 0.5) * Math.sin((Math.PI * i) / d.length);
    n.buffer = b;
    g.gain.value = 0.043;
    f.frequency.value = t > 3.4 ? 640 : 2300;
    n.connect(f).connect(g).connect(a.destination);
    n.start(base + t);
  }
}
