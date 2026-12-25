import type { Request, Response } from 'express';
import type { Speech } from '../ai/ai.types';
import { toJson } from './speech.service';

/**
 * Sends a finished speech: with the times of its letters for `Accept: application/json`, otherwise the sound alone, as an <audio>
 * element needs it. Who leaves before it is ready is not waited for.
 */
export async function sendSpeech(
  request: Request,
  response: Response,
  cacheControl: string,
  speak: (left: AbortSignal) => Promise<Speech>,
): Promise<void> {
  const left = new AbortController();
  response.on('close', () => left.abort());
  let speech: Speech;
  try {
    speech = await speak(left.signal);
  } catch (error) {
    if (left.signal.aborted) return;
    throw error;
  }
  response.status(200).set({ 'Cache-Control': cacheControl, Vary: 'Accept' });
  if (request.headers.accept?.includes('application/json')) response.json({ data: toJson(speech) });
  else response.set('Content-Type', speech.contentType).send(speech.audio);
}
