import { Inject, Injectable } from '@nestjs/common';
import { ROOM_REGISTRY } from '@itla/scene-config';
import { ASSISTANT_LIMITS, type AssistantAction } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters } from '../ai/ai.types';
import { UsageService } from '../ai/usage.service';
import {
  collectSources,
  mergeNeeds,
  MODEL_ANSWER_JSON_SCHEMA,
  ModelAnswerSchema,
  SHOWN_OBJECTS,
  systemPrompt,
  turnPrompt,
  type ModelAnswer,
  type PromptSource,
} from './ai-prompt';
import { findUnsupportedClaim } from './answer-check';
import { courseSource, documentSource, type Draft, type TurnInput } from './draft';

/** Facts about the building that an answer may repeat without citing a source, e.g. "room 5". */
const BUILDING = ROOM_REGISTRY.flatMap((r) => [...Object.values(r.name), ...Object.values(r.description)]);

/** One model call per message: no loop and no tools the model could run itself. */
@Injectable()
export class AiResponder {
  constructor(
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
    private readonly usage: UsageService,
  ) {}

  /** Throws ProviderError when there is no usable answer; the caller then falls back to the guided responder. */
  async respond(input: TurnInput, extraInstructions: string, signal?: AbortSignal): Promise<Draft> {
    const llm = this.ai.llm!;
    const sources = collectSources(input);
    const output = await this.usage.track('LLM', llm.id, async () => {
      const { output: value, usage } = await llm.generate({
        system: systemPrompt(extraInstructions),
        history: input.history,
        prompt: turnPrompt(input, sources),
        schema: MODEL_ANSWER_JSON_SCHEMA,
        ...(signal && { signal }),
      });
      return { value, ...usage };
    });

    const reject = async (reason: string) => {
      await this.usage.recordBlocked(llm.id, reason);
      return new ProviderError('invalid-output', `${llm.id}: ${reason}`);
    };
    const parsed = ModelAnswerSchema.safeParse(output);
    if (!parsed.success) throw await reject('answer does not follow the schema');
    const answer = parsed.data;
    const text = answer.answer.trim();
    if (!text || text.length > ASSISTANT_LIMITS.maxSpeechChars)
      throw await reject('answer is empty or too long');

    // Keys the model made up are not in the list and simply disappear.
    const cited = sources.filter((s) => answer.sources.includes(s.key));
    if ((answer.grounding === 'grounded' || answer.grounding === 'partial') && cited.length === 0) {
      throw await reject('states facts without a source');
    }
    const problem = findUnsupportedClaim(
      {
        answer: text,
        sources: cited.map((s) => s.text),
        mentioned: [
          input.text,
          ...input.history.filter((m) => m.role === 'visitor').map((m) => m.text),
          ...BUILDING,
        ],
      },
      input.locale,
    );
    if (problem) throw await reject(problem);

    return {
      answer: text,
      grounding: answer.grounding,
      sources: cited
        .slice(0, 10)
        .map((s) => (s.course ? courseSource(s.course) : documentSource(s.document!))),
      actions: toActions(answer, sources),
      suggestions: answer.suggestions
        .map((s) => s.trim())
        .filter((s) => s && s.length <= ASSISTANT_LIMITS.maxSuggestionChars)
        .slice(0, 3),
      needs: mergeNeeds(input.needs, answer.needs),
      ...(answer.actions.some((a) => a.type === 'say_goodbye') && { gesture: 'goodbye' as const }),
    };
  }
}

/** Translates the model's proposals into real actions. A proposal without a valid target is dropped, never guessed. */
function toActions(answer: ModelAnswer, sources: readonly PromptSource[]): AssistantAction[] {
  const actions = answer.actions.slice(0, 2).flatMap(({ type, room, object, course }): AssistantAction[] => {
    const courseId = sources.find((s) => s.key === course)?.course?.course.id;
    switch (type) {
      case 'start_tour':
        return [{ type: 'START_TOUR' }];
      case 'end_tour':
        return [{ type: 'END_TOUR' }];
      case 'return_to_reception':
        return [{ type: 'RETURN_TO_RECEPTION' }];
      case 'go_to_room':
        return room ? [{ type: 'NAVIGATE_TO_ROOM', roomId: room }] : [];
      case 'show_room_info':
        return room ? [{ type: 'SHOW_ROOM_INFO', roomId: room }] : [];
      case 'show_object': {
        const shown = SHOWN_OBJECTS.find((o) => o.id === object);
        return shown ? [{ type: 'FOCUS_OBJECT', sceneId: shown.sceneId, objectId: shown.id }] : [];
      }
      case 'show_course':
        return courseId ? [{ type: 'SHOW_COURSE', courseId }] : [];
      case 'open_request_form':
        return [{ type: 'SHOW_BOOKING', ...(courseId && { courseId }) }];
      case 'connect_administrator':
        return [{ type: 'REQUEST_ADMIN_HANDOFF', reason: 'visitor_requested_human' }];
      case 'say_goodbye':
        return [];
    }
  });
  if (answer.grounding === 'unknown' && !actions.some((a) => a.type === 'REQUEST_ADMIN_HANDOFF')) {
    actions.push({ type: 'REQUEST_ADMIN_HANDOFF', reason: 'information_unavailable' });
  }
  return actions;
}
