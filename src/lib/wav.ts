const TARGET_RATE = 16000;

function encodeWav(chunks: Float32Array[], rate: number): Blob {
  const input = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) { input.set(c, offset); offset += c.length; }
  const ratio = rate / TARGET_RATE;
  const length = Math.floor(input.length / ratio);
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, "RIFF"); view.setUint32(4, 36 + length * 2, true); ascii(8, "WAVE");
  ascii(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, TARGET_RATE, true); view.setUint32(28, TARGET_RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, "data"); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}

/** Records 16 kHz mono WAV; stops after a pause once speech was heard, after 8 s with no speech, or at maxMs. wav is null when no speech was heard. */
export async function recordWav(maxMs: number, silenceMs = 1600) {
  // Gawah never speaks while listening, so no echo cancelling: on Android it switches the phone to call audio
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext();
  void ctx.resume();
  const source = ctx.createMediaStreamSource(stream);
  const node = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  const started = performance.now();
  let quietSince = started, heard = false, stopped = false;
  let resolve!: (wav: Blob | null) => void;
  const done = new Promise<Blob | null>((r) => { resolve = r; });

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(limit);
    node.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    // noise alone makes the transcriber invent words, so nothing is sent unless speech was heard
    resolve(heard ? encodeWav(chunks, ctx.sampleRate) : null);
  };

  node.onaudioprocess = (e) => {
    const data = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(data));
    let sum = 0;
    for (const x of data) sum += x * x;
    const now = performance.now();
    if (Math.sqrt(sum / data.length) > 0.012) { heard = true; quietSince = now; }
    if ((heard && now - quietSince > silenceMs) || (!heard && now - started > 8000) || now - started > maxMs) stop();
  };
  source.connect(node);
  node.connect(ctx.destination);
  // hard limit even if the audio graph never runs
  const limit = setTimeout(stop, maxMs);
  return { done, stop };
}
