# Phase 04: knowledge base

## 1. Sources

| Source              | Holds                                                                                                                | Visible to visitors when             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Courses             | Name, texts, outcomes, prerequisites, ages, duration, lessons, price, schedule, trial rules, assessment, certificate | `PUBLISHED`                          |
| Knowledge documents | Everything else: academy, methods, teachers, FAQ, contacts, rules                                                    | `APPROVED` and not past `validUntil` |
| Room registry       | Names and descriptions of the ten rooms                                                                              | Always                               |

The database is empty. **No academy content was written in this phase**, because none was provided. Prices appear only when a price is
entered _and_ marked visible. An empty field counts as "not confirmed", never as "no".

## 2. Documents

A document has a topic (`academy.about`, `faq.parking`), a language, a title, a text and optionally an end date. One version per topic
and language can be approved. Topics with a fixed meaning: `academy.about` answers "tell me about the academy"; `faq.` marks
questions and answers.

```mermaid
flowchart LR
  D[Draft] -->|submit| R[In review] -->|return| D
  D -->|approve| A[Approved]
  R -->|approve| A
  A -->|retire, or a newer version is approved| X[Retired]
```

Editors write drafts. Only OWNER and ADMIN approve or retire. An approved text is never edited; a change is a new version, so old
answers can still be traced to their exact source. Approval needs a finished index.

## 3. Indexing

On every save: split at headings, pack paragraphs up to 1,100 characters, store the normalised text, and compute embeddings when a
provider is configured. The state (`PENDING`, `INDEXED`, `FAILED` with reason, number of chunks) is shown in the admin app, with a
button to index one document or all of them again. This is needed after an embedding provider is switched on.

## 4. Search

1. The question is normalised; Uzbek in Cyrillic is converted to Latin; common words are dropped; at most twelve terms remain.
2. **Text:** trigram similarity (`pg_trgm`), which tolerates Uzbek endings and typing errors. Rare words weigh more.
3. **Meaning:** cosine distance of embeddings (`pgvector`, 1,024 dimensions, HNSW), if a provider is configured.
4. Both orders are combined by reciprocal rank fusion. Filters: approved, valid, and the visitor's language. A text in another
   language is used only if the topic does not exist in the visitor's language.
5. The best six pieces go to the model. In guided mode a piece is shown word for word if it covers enough of the question.

Every answer stores the document id and version it used.

## 5. Open questions

An answer that is `unknown` or `partial` is listed under "Javobsiz savollar". From there staff write the missing document in one step.

The page "Yetishmayotgan ma'lumotlar" lists the texts and course fields that are still missing, by topic and language, before anybody has
asked. Text files can be loaded into a draft; nothing is published without approval. "Hammasini qayta indekslash" indexes every document
again, for example after a change of the embedding provider.

## 6. Not verified

The quality of Voyage embeddings for Uzbek is unknown and must be measured with real questions. Without them the text search alone
works; it does not find synonyms.
