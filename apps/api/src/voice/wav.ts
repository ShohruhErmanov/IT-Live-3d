import { BadRequestException } from '@nestjs/common';
import { RECEPTIONIST_LIMITS } from '@itla/shared-types';

const SAMPLE_RATE = 16_000;

/** Accepts exactly what the site records: 16 kHz mono PCM16 with a plain 44-byte header. Everything else is refused. */
export function assertRecording(wav: unknown): asserts wav is Buffer {
  const invalid = (reason: string) => new BadRequestException(`Not a valid recording: ${reason}`);
  if (!Buffer.isBuffer(wav) || wav.length <= 44) throw invalid('empty');
  const tag = (at: number) => wav.toString('latin1', at, at + 4);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data')
    throw invalid('no WAV header');
  const format = {
    pcm: wav.readUInt16LE(20),
    channels: wav.readUInt16LE(22),
    rate: wav.readUInt32LE(24),
    bits: wav.readUInt16LE(34),
  };
  if (format.pcm !== 1 || format.channels !== 1 || format.rate !== SAMPLE_RATE || format.bits !== 16) {
    throw invalid('16 kHz mono PCM16 expected');
  }
  if (wav.length - 44 > RECEPTIONIST_LIMITS.maxRecordingSeconds * SAMPLE_RATE * 2) throw invalid('too long');
}
