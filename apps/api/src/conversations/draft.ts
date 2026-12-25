import type {
  AssistantAction,
  CharacterAnimationId,
  Grounding,
  KnowledgeSourceRef,
  Locale,
  PublicCourse,
  RoomId,
  VisitorNeeds,
} from '@itla/shared-types';
import type { RoomText } from '../tour/rooms.service';
import type { KnowledgeHit } from '../knowledge/knowledge.service';

/** What a responder (rules or model) proposes. `composeTurn` checks it and makes an AssistantTurn of it. */
export interface Draft {
  answer: string;
  grounding: Grounding;
  sources: KnowledgeSourceRef[];
  /** Everything but SPEAK. */
  actions: AssistantAction[];
  suggestions: string[];
  needs: VisitorNeeds;
  /** What the figure does instead of the gesture that belongs to the grounding. */
  gesture?: CharacterAnimationId;
  /** The question of the needs assessment that this answer ends with. */
  asked?: keyof VisitorNeeds;
}

export interface CourseEntry {
  course: PublicCourse;
  revision: number;
}

/** Everything a responder may look at. Contact data is already removed from the texts. */
export interface TurnInput {
  text: string;
  locale: Locale;
  roomId?: RoomId;
  history: readonly { role: 'visitor' | 'assistant'; text: string }[];
  needs: VisitorNeeds;
  asked?: keyof VisitorNeeds;
  rooms: readonly RoomText[];
  courses: readonly CourseEntry[];
  knowledge: readonly KnowledgeHit[];
}

export function courseSource({ course, revision }: CourseEntry): KnowledgeSourceRef {
  return { kind: 'course', documentId: course.id, version: revision, title: course.title };
}

export function documentSource(
  hit: Pick<KnowledgeHit, 'documentId' | 'version' | 'title'>,
): KnowledgeSourceRef {
  return { kind: 'document', documentId: hit.documentId, version: hit.version, title: hit.title };
}
