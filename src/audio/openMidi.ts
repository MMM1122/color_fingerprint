import * as Tone from 'tone';
import type { MusicalNoteEvent } from './noteEvents';

export async function openMidi(file: File, signal: AbortSignal) {
  if (file.size > 4 * 1024 * 1024) throw new Error('Choose a MIDI file under 4 MB.');
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  return new Promise<{ buffer: Tone.ToneAudioBuffer; notes: MusicalNoteEvent[] }>((resolve, reject) => {
    const worker = new Worker(new URL('./midiWorker.ts', import.meta.url), { type: 'module' });
    const close = () => {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => {
      close();
      reject(new DOMException('File selection changed', 'AbortError'));
    };
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = (e) => {
      close();
      reject(new Error(e.message));
    };
    worker.onmessage = (e) => {
      close();
      if (e.data.error) {
        reject(new Error(e.data.error));
        return;
      }
      const { left, right, rate, notes } = e.data;
      try {
        const audio = new AudioBuffer({ length: left.length, sampleRate: rate, numberOfChannels: 2 });
        audio.copyToChannel(left, 0);
        audio.copyToChannel(right, 1);
        resolve({ buffer: new Tone.ToneAudioBuffer(audio), notes });
      } catch (error) {
        reject(error);
      }
    };
    worker.postMessage(bytes, [bytes]);
  });
}
