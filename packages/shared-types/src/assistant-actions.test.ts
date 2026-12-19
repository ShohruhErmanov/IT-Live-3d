import { describe, expect, it } from 'vitest';
import { AssistantActionSchema, parseAssistantTurn } from './assistant-actions.js';

const conversationId = '0b6f1f2e-6a7c-4c47-9d0e-1f2a3b4c5d6e';
const turnId = '5f0c7d9a-2b1e-4c3d-8e7f-6a5b4c3d2e1f';
const docId = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

describe('AssistantActionSchema', () => {
  it('accepts a whitelisted animation', () => {
    const r = AssistantActionSchema.safeParse({ type: 'PLAY_ANIMATION', animation: 'greeting' });
    expect(r.success).toBe(true);
    expect(r.success && r.data).toEqual({ type: 'PLAY_ANIMATION', animation: 'greeting', loop: false });
  });

  it('rejects free-form animation names', () => {
    expect(AssistantActionSchema.safeParse({ type: 'PLAY_ANIMATION', animation: 'backflip' }).success).toBe(
      false,
    );
  });

  it('rejects unknown action types (no arbitrary operations)', () => {
    expect(AssistantActionSchema.safeParse({ type: 'EXECUTE_JS', code: 'alert(1)' }).success).toBe(false);
    expect(AssistantActionSchema.safeParse({ type: 'RUN_SQL', sql: 'DROP TABLE x' }).success).toBe(false);
  });

  it('rejects navigation to rooms that are not in the scene registry', () => {
    expect(AssistantActionSchema.safeParse({ type: 'NAVIGATE_TO_ROOM', roomId: 'server-room' }).success).toBe(
      false,
    );
    expect(
      AssistantActionSchema.safeParse({ type: 'NAVIGATE_TO_ROOM', roomId: 'frontend-lab' }).success,
    ).toBe(true);
  });

  it('requires UUID entity ids', () => {
    expect(AssistantActionSchema.safeParse({ type: 'SHOW_COURSE', courseId: 'python-101' }).success).toBe(
      false,
    );
  });

  it('bounds speech length', () => {
    const text = 'a'.repeat(1201);
    expect(AssistantActionSchema.safeParse({ type: 'SPEAK', text, locale: 'uz' }).success).toBe(false);
  });
});

describe('parseAssistantTurn', () => {
  const speak = { type: 'SPEAK', text: 'Salom!', locale: 'uz' } as const;

  it('accepts a grounded turn with sources', () => {
    const r = parseAssistantTurn({
      conversationId,
      turnId,
      grounding: 'grounded',
      sources: [{ documentId: docId, version: 3 }],
      actions: [speak, { type: 'PLAY_ANIMATION', animation: 'talking', loop: true }],
    });
    expect(r.success).toBe(true);
  });

  it('rejects a grounded turn without sources', () => {
    const r = parseAssistantTurn({
      conversationId,
      turnId,
      grounding: 'grounded',
      sources: [],
      actions: [speak],
    });
    expect(r.success).toBe(false);
  });

  it('rejects a turn without any SPEAK action', () => {
    const r = parseAssistantTurn({
      conversationId,
      turnId,
      grounding: 'unknown',
      sources: [],
      actions: [{ type: 'REQUEST_ADMIN_HANDOFF', reason: 'information_unavailable' }],
    });
    expect(r.success).toBe(false);
  });

  it('caps the number of actions per turn', () => {
    const r = parseAssistantTurn({
      conversationId,
      turnId,
      grounding: 'unknown',
      sources: [],
      actions: Array.from({ length: 9 }, () => speak),
    });
    expect(r.success).toBe(false);
  });
});
