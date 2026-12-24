import { RECEPTIONIST_LIMITS } from '@itla/shared-types';
import { encodeWav, loudnessOf, SAMPLE_RATE } from './wav';

export type MicrophoneProblem = 'denied' | 'missing' | 'unsupported';

export class MicrophoneError extends Error {
  constructor(readonly problem: MicrophoneProblem) {
    super(problem);
    this.name = 'MicrophoneError';
  }
}

export interface Recording {
  /** Ends the recording, releases the microphone and returns a WAV file. */
  stop: () => Promise<Blob>;
  /** Releases the microphone and forgets what was recorded. */
  cancel: () => void;
  /** 0–1, for the level display. */
  loudness: () => number;
}

/**
 * Asks for the microphone and records until `stop`, at most 30 seconds. Called only from the microphone button: nothing
 * is opened in advance and nothing keeps listening afterwards.
 */
export async function startRecording(onLimit: () => void): Promise<Recording> {
  // Missing on pages without HTTPS and in some embedded browsers, which the type does not say.
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  if (!devices || typeof MediaRecorder === 'undefined') throw new MicrophoneError('unsupported');
  let stream: MediaStream;
  try {
    stream = await devices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    throw new MicrophoneError(
      name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'missing' : 'unsupported',
    );
  }

  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  context.createMediaStreamSource(stream).connect(analyser);
  const signal = new Uint8Array(analyser.fftSize);

  const parts: Blob[] = [];
  const recorder = new MediaRecorder(stream);
  recorder.addEventListener('dataavailable', ({ data }) => parts.push(data));
  const stopped = new Promise<void>((resolve) => {
    recorder.addEventListener('stop', () => resolve());
  });
  recorder.start();
  // A little less than the server accepts: the recorder needs a moment to stop.
  const timer = setTimeout(onLimit, (RECEPTIONIST_LIMITS.maxRecordingSeconds - 0.5) * 1000);

  const release = () => {
    clearTimeout(timer);
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  };
  return {
    loudness: () => {
      analyser.getByteTimeDomainData(signal);
      return loudnessOf(signal);
    },
    cancel: () => {
      release();
      void context.close();
    },
    stop: async () => {
      release();
      await stopped;
      try {
        return encodeWav(await toSpeechSamples(context, new Blob(parts)));
      } finally {
        void context.close();
      }
    },
  };
}

/** Browsers record in different formats; the speech service wants 16 kHz mono. */
async function toSpeechSamples(context: AudioContext, recorded: Blob): Promise<Float32Array> {
  const audio = await context.decodeAudioData(await recorded.arrayBuffer());
  const length = Math.min(audio.duration, RECEPTIONIST_LIMITS.maxRecordingSeconds) * SAMPLE_RATE;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.floor(length)), SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}
