import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AdminKnowledgeDocument, KnowledgeInput, KnowledgeTransition, Locale } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters } from '../ai/ai.types';
import { UsageService } from '../ai/usage.service';
import { isUniqueViolation } from '../common/database-errors';
import { normalize, normalizeQuery, searchTerms } from '../conversations/text';
import { Database } from '../database/database.service';
import { Prisma, type KnowledgeDocument } from '../generated/prisma/client';
import { chunkText } from './chunk';
import { fuse, rankByText } from './ranking';

export interface KnowledgeHit {
  chunkId: string;
  documentId: string;
  version: number;
  topic: string;
  title: string;
  heading: string | null;
  content: string;
  locale: Locale;
  /** 0–1, how much of the question the text covers; 0 for hits that only the vector search found. */
  textScore: number;
}

/** From this score on a text may be shown literally as the answer (guided mode). Tuned with knowledge.e2e tests. */
export const ANSWER_SCORE = 0.55;

const TRANSITIONS: Record<
  KnowledgeTransition,
  { from: KnowledgeDocument['status'][]; to: KnowledgeDocument['status'] }
> = {
  submit: { from: ['DRAFT'], to: 'IN_REVIEW' },
  return: { from: ['IN_REVIEW'], to: 'DRAFT' },
  approve: { from: ['DRAFT', 'IN_REVIEW'], to: 'APPROVED' },
  retire: { from: ['APPROVED'], to: 'RETIRED' },
};

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);
  private reindexing = false;

  constructor(
    private readonly db: Database,
    private readonly usage: UsageService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
  ) {}

  // ---- Search ----------------------------------------------------------------------------------------------------------

  /**
   * Approved, still valid texts that fit the question, best first. Only they can ever reach a visitor. A text in another
   * language is returned only where the topic does not exist in the visitor's language.
   */
  async search(question: string, locale: Locale, limit = 6): Promise<KnowledgeHit[]> {
    const terms = searchTerms(normalizeQuery(question, locale));
    if (terms.length === 0) return [];
    const [text, vector] = await Promise.all([this.searchText(terms), this.searchVector(question)]);
    const byText = [...text.scores].sort((a, b) => b[1] - a[1]);
    const order = fuse([byText.map(([id]) => id), vector]).slice(0, limit * 3);
    if (order.length === 0) return [];

    const chunks = await this.db.knowledgeChunk.findMany({
      where: { id: { in: order }, document: approved() },
      include: { document: true },
    });
    const hits = order.flatMap((id): KnowledgeHit[] => {
      const chunk = chunks.find((c) => c.id === id);
      if (!chunk) return [];
      const { document } = chunk;
      return [
        {
          chunkId: id,
          documentId: document.id,
          version: document.version,
          topic: document.topic,
          title: document.title,
          heading: chunk.heading,
          content: chunk.content,
          locale: document.locale as Locale,
          textScore: text.scores.get(id) ?? 0,
        },
      ];
    });
    const own = new Set(
      (
        await this.db.knowledgeDocument.findMany({
          where: { ...approved(), locale, topic: { in: hits.map((h) => h.topic) } },
          select: { topic: true },
        })
      ).map((d) => d.topic),
    );
    return hits.filter((h) => h.locale === locale || !own.has(h.topic)).slice(0, limit);
  }

  /** The approved document of a known topic, e.g. `academy.about`. */
  async byTopic(topic: string, locale: Locale): Promise<KnowledgeDocument | null> {
    return this.db.knowledgeDocument.findFirst({ where: { ...approved(), topic, locale } });
  }

  private async searchText(terms: string[]): Promise<{ scores: Map<string, number> }> {
    const now = new Date();
    const [rows, total] = await Promise.all([
      this.db.$queryRaw<{ id: string; similarities: number[] }[]>`
        SELECT c.id::text AS id,
               ARRAY(SELECT word_similarity(t.term, c."searchText")::float8
                       FROM unnest(${terms}::text[]) WITH ORDINALITY AS t(term, n) ORDER BY t.n) AS similarities
          FROM knowledge_chunks c
          JOIN knowledge_documents d ON d.id = c."documentId"
         WHERE d.status = 'APPROVED' AND (d."validUntil" IS NULL OR d."validUntil" > ${now})
           AND c."searchText" %> ANY(${terms}::text[])
         LIMIT 200`,
      this.db.knowledgeChunk.count({ where: { document: approved(now) } }),
    ]);
    return { scores: rankByText(rows, total) };
  }

  /** Empty without an embedding provider, and when it fails: the text search still answers. */
  private async searchVector(question: string): Promise<string[]> {
    const { embedding } = this.ai;
    if (!embedding) return [];
    try {
      const [vector] = await this.usage.track('EMBEDDING', embedding.id, async () => {
        const { vectors, tokens } = await embedding.embed([question], 'query');
        return { value: vectors, inputTokens: tokens };
      });
      const rows = await this.db.$queryRaw<{ id: string }[]>`
        SELECT c.id::text AS id
          FROM knowledge_chunks c
          JOIN knowledge_documents d ON d.id = c."documentId"
         WHERE d.status = 'APPROVED' AND (d."validUntil" IS NULL OR d."validUntil" > ${new Date()})
           AND c."embeddingModel" = ${embedding.id}
         ORDER BY c.embedding <=> ${toVector(vector!)}::vector
         LIMIT 8`;
      return rows.map((r) => r.id);
    } catch (error) {
      if (error instanceof ProviderError) return [];
      throw error;
    }
  }

  // ---- Index -----------------------------------------------------------------------------------------------------------

  /** Cuts a document into chunks again. A failure is stored with the document, where staff can see it. */
  async index(id: string): Promise<void> {
    const document = await this.get(id);
    try {
      const chunks = chunkText(document.content);
      const texts = chunks.map((c) => [document.title, c.heading, c.content].filter(Boolean).join('\n'));
      const vectors = await this.embedDocuments(texts);
      await this.db.$transaction(async (tx) => {
        await tx.knowledgeChunk.deleteMany({ where: { documentId: id } });
        const rows = await tx.knowledgeChunk.createManyAndReturn({
          data: chunks.map((chunk, position) => ({
            documentId: id,
            position,
            ...chunk,
            searchText: normalize(texts[position]!),
          })),
          select: { id: true, position: true },
        });
        for (const row of vectors ? rows : []) {
          await tx.$executeRaw`
            UPDATE knowledge_chunks
               SET embedding = ${toVector(vectors![row.position]!)}::vector, "embeddingModel" = ${this.ai.embedding!.id}
             WHERE id = ${row.id}::uuid`;
        }
        await tx.knowledgeDocument.update({
          where: { id },
          data: { indexStatus: 'INDEXED', indexError: null },
        });
      });
    } catch (error) {
      this.logger.error(`Indexing ${id} failed: ${error instanceof Error ? error.message : String(error)}`);
      await this.db.knowledgeDocument.update({
        where: { id },
        data: {
          indexStatus: 'FAILED',
          indexError: error instanceof ProviderError ? error.message : 'Internal error, see the server log',
        },
      });
    }
  }

  private async embedDocuments(texts: string[]): Promise<number[][] | null> {
    const { embedding } = this.ai;
    if (!embedding || texts.length === 0) return null;
    return this.usage.track('EMBEDDING', embedding.id, async () => {
      const { vectors, tokens } = await embedding.embed(texts, 'document');
      return { value: vectors, inputTokens: tokens };
    });
  }

  // ---- Editing ---------------------------------------------------------------------------------------------------------

  async list(): Promise<AdminKnowledgeDocument[]> {
    const [documents, chunks] = await Promise.all([
      this.db.knowledgeDocument.findMany({
        orderBy: [{ topic: 'asc' }, { locale: 'asc' }, { version: 'desc' }],
        take: 1000,
      }),
      this.db.knowledgeChunk.groupBy({ by: ['documentId'], _count: { _all: true, embeddingModel: true } }),
    ]);
    const counts = new Map(chunks.map((c) => [c.documentId, c._count]));
    return documents.map((d) => toAdmin(d, counts.get(d.id)));
  }

  /** Every topic and language keeps its history: a new text is a new version, an approved one is never overwritten. */
  async create(input: KnowledgeInput): Promise<AdminKnowledgeDocument> {
    const last = await this.db.knowledgeDocument.aggregate({
      where: { topic: input.topic, locale: input.locale },
      _max: { version: true },
    });
    try {
      const document = await this.db.knowledgeDocument.create({
        data: { ...input, version: (last._max.version ?? 0) + 1 },
      });
      await this.index(document.id);
      return await this.view(document.id);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Someone just created this version, please retry');
      throw error;
    }
  }

  async update(id: string, input: KnowledgeInput): Promise<AdminKnowledgeDocument> {
    const changed = await this.db.knowledgeDocument.updateMany({
      where: { id, status: 'DRAFT', topic: input.topic, locale: input.locale },
      data: {
        title: input.title,
        content: input.content,
        validUntil: input.validUntil,
        indexStatus: 'PENDING',
      },
    });
    if (changed.count === 0) {
      await this.get(id);
      throw new ConflictException(
        'Only the title and text of a draft can be changed; create a new version instead',
      );
    }
    await this.index(id);
    return this.view(id);
  }

  /** Approving replaces the version that was public until now, in one step. */
  async transition(
    id: string,
    action: KnowledgeTransition,
    actorId: string,
  ): Promise<AdminKnowledgeDocument> {
    const { from, to } = TRANSITIONS[action];
    await this.db.$transaction(async (tx) => {
      const document = await tx.knowledgeDocument.findUnique({ where: { id } });
      if (!document) throw new NotFoundException('Document not found');
      if (to === 'APPROVED') {
        if (document.indexStatus !== 'INDEXED') {
          throw new ConflictException('The document is not indexed yet; index it again before approving');
        }
        await tx.knowledgeDocument.updateMany({
          where: { topic: document.topic, locale: document.locale, status: 'APPROVED' },
          data: { status: 'RETIRED' },
        });
      }
      const { count } = await tx.knowledgeDocument.updateMany({
        where: { id, status: { in: from } },
        data: { status: to, ...(to === 'APPROVED' && { approvedById: actorId, approvedAt: new Date() }) },
      });
      if (count === 0) throw new ConflictException(`Not possible while the document is ${document.status}`);
    });
    return this.view(id);
  }

  async reindex(id: string): Promise<AdminKnowledgeDocument> {
    await this.index(id);
    return this.view(id);
  }

  /**
   * Indexes everything that is not withdrawn again, for example after an embedding provider was connected. It runs in the
   * background; the list shows how far it is. Returns the number of documents, or null if it is already running.
   */
  async reindexAll(): Promise<number | null> {
    if (this.reindexing) return null;
    this.reindexing = true;
    let documents: { id: string }[];
    try {
      const where = { status: { not: 'RETIRED' as const } };
      documents = await this.db.knowledgeDocument.findMany({ where, select: { id: true } });
    } catch (error) {
      this.reindexing = false;
      throw error;
    }
    void (async () => {
      try {
        // One after the other, so that a provider's rate limit is not reached. The old index stays in use until then.
        for (const { id } of documents) await this.index(id);
      } catch (error) {
        this.logger.error(`Indexing all stopped: ${String(error)}`);
      } finally {
        this.reindexing = false;
      }
    })();
    return documents.length;
  }

  private async get(id: string): Promise<KnowledgeDocument> {
    const document = await this.db.knowledgeDocument.findUnique({ where: { id } });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }

  private async view(id: string): Promise<AdminKnowledgeDocument> {
    const [document, count] = await Promise.all([
      this.get(id),
      this.db.knowledgeChunk.aggregate({
        where: { documentId: id },
        _count: { _all: true, embeddingModel: true },
      }),
    ]);
    return toAdmin(document, count._count);
  }
}

function approved(now = new Date()): Prisma.KnowledgeDocumentWhereInput {
  return { status: 'APPROVED', OR: [{ validUntil: null }, { validUntil: { gt: now } }] };
}

const toVector = (values: readonly number[]) => `[${values.join(',')}]`;

function toAdmin(
  d: KnowledgeDocument,
  count?: { _all: number; embeddingModel: number },
): AdminKnowledgeDocument {
  return {
    id: d.id,
    topic: d.topic,
    locale: d.locale as Locale,
    title: d.title,
    content: d.content,
    validUntil: d.validUntil?.toISOString() ?? null,
    version: d.version,
    status: d.status,
    indexStatus: d.indexStatus,
    indexError: d.indexError,
    chunkCount: count?._all ?? 0,
    embeddedCount: count?.embeddingModel ?? 0,
    updatedAt: d.updatedAt.toISOString(),
  };
}
