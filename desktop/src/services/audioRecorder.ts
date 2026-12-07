/**
 * Captures live microphone audio cleanly while Push-to-Talk or Hands-Free is held,
 * downsamples to 16 kHz mono 16-bit PCM RIFF/WAV (natively accepted by whisper-cli),
 * and immediately releases microphone hardware handles when stopped.
 */
export class LiveWavRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 48000;
  private startedAt = 0;
  private recording = false;
  private lastLevelSent = 0;

  isRecording(): boolean {
    return this.recording;
  }

  async start(onLevel?: (level: number) => void): Promise<void> {
    if (this.recording) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone capture is unavailable in this environment.');
    }

    this.chunks = [];
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new Ctx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
    this.sampleRate = this.audioCtx.sampleRate || 48000;
    this.source = this.audioCtx.createMediaStreamSource(this.stream);
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    const silentSink = this.audioCtx.createGain();
    silentSink.gain.value = 0;

    this.processor.onaudioprocess = (evt) => {
      if (!this.recording) return;
      const data = evt.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(data));
      if (onLevel) {
        const now = Date.now();
        if (now - this.lastLevelSent >= 85) {
          this.lastLevelSent = now;
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length);
          const scaled = Math.min(100, Math.max(12, Math.round(rms * 420)));
          onLevel(scaled);
        }
      }
    };

    this.source.connect(this.processor);
    this.processor.connect(silentSink);
    silentSink.connect(this.audioCtx.destination);
    this.startedAt = Date.now();
    this.recording = true;
  }

  async stop(): Promise<{ wavBuffer: Uint8Array; durationMs: number }> {
    const durationMs = Math.max(0, Date.now() - this.startedAt);
    this.recording = false;

    try {
      this.processor?.disconnect();
      this.source?.disconnect();
    } catch {
      // ignore disconnect race
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      await this.audioCtx.close().catch(() => undefined);
    }

    this.processor = null;
    this.source = null;
    this.stream = null;
    this.audioCtx = null;

    const merged = mergeFloatChunks(this.chunks);
    this.chunks = [];
    const resampled = downsampleTo16k(merged, this.sampleRate);
    return {
      wavBuffer: encodeWav16kMono(resampled),
      durationMs,
    };
  }
}

function mergeFloatChunks(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function downsampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000 || input.length === 0) return input;
  const ratio = sourceRate / 16000;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / (end - start);
  }
  return out;
}

function encodeWav16kMono(samples: Float32Array): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 16000, true); // sample rate
  view.setUint32(28, 32000, true); // byte rate (16000 * 1 * 2)
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
