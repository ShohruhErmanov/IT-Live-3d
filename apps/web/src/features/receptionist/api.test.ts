import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchConfig, sendMessage } from './api';

const id = '11111111-1111-4111-8111-111111111111';
const answer = {
  type: 'turn',
  turn: {
    conversationId: id,
    turnId: id,
    mode: 'guided',
    grounding: 'conversational',
    sources: [],
    actions: [{ type: 'SPEAK', text: 'Ўзбекча matn', locale: 'uz' }],
    suggestions: [],
  },
};
const reply = (body: BodyInit, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(body, { status }))),
  );
/** Cuts the bytes at bad places, in the middle of letters and events. */
const stream = (text: string, size: number) => {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      controller.close();
    },
  });
};
afterEach(() => vi.unstubAllGlobals());

describe('receptionist API client', () => {
  it('reads the answer from a stream in any portions', async () => {
    const events = [{ type: 'status', status: 'thinking' }, answer].map(
      (e) => `data: ${JSON.stringify(e)}\n\n`,
    );
    reply(stream(events.join(''), 7));
    const turn = await sendMessage(id, { text: 'Salom' });
    expect(turn.actions[0]).toMatchObject({ text: 'Ўзбекча matn' });
  });

  it('refuses an answer with an action or a room that is not on the list', async () => {
    for (const action of [
      { type: 'RUN_SCRIPT', code: 'alert(1)' },
      { type: 'NAVIGATE_TO_ROOM', roomId: 'secret-room' },
    ]) {
      const turn = { ...answer.turn, actions: [...answer.turn.actions, action] };
      reply(`data: ${JSON.stringify({ type: 'turn', turn })}\n\n`);
      await expect(sendMessage(id, { text: 'Salom' })).rejects.toMatchObject({ code: 'NETWORK' });
    }
  });

  it('passes on the error code of the server, and none for a foreign page', async () => {
    reply(JSON.stringify({ error: { code: 'RATE_LIMITED', message: '', requestId: 'r' } }), 429);
    await expect(sendMessage(id, { text: 'Salom' })).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    reply('<html>Bad gateway</html>', 502);
    await expect(fetchConfig()).rejects.toMatchObject({ code: 'NETWORK' });
  });
});
