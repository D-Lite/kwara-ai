import type { Question, SummitState } from "./model";

type QuestionRow = Omit<Question, "pinned" | "answered"> & {
  pinned: number;
  answered: number;
  voted: number;
};

export function store(db: D1Database) {
  const query = (sql: string, ...values: (string | number | null)[]) => db.prepare(sql).bind(...values);

  function questions(clientId: string) {
    return query(
      `SELECT q.id, q.text, q.author, q.pinned, q.answered, q.created_at AS createdAt,
       COUNT(u.client_id) AS upvotes, COUNT(CASE WHEN u.client_id = ? THEN 1 END) AS voted
       FROM questions q LEFT JOIN upvotes u ON q.id = u.question_id
       GROUP BY q.id ORDER BY q.created_at DESC, q.id`, clientId,
    );
  }

  function readQuestions(rows: unknown[]): Question[] {
    return (rows as QuestionRow[]).map(({ id, text, author, createdAt, pinned, answered, upvotes }) =>
      ({ id, text, author, createdAt, pinned: !!pinned, answered: !!answered, upvotes }));
  }

  return {
    async state(clientId: string): Promise<SummitState> {
      const result = await questions(clientId).all<QuestionRow>();
      return {
        questions: readQuestions(result.results),
        upvotedQuestionIds: result.results.filter((row) => row.voted).map((row) => row.id),
      };
    },
    async ask(text: string, author: string, clientId: string) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const cutoff = new Date(Date.now() - 60_000).toISOString();
      const [, , result] = await db.batch([
        query("DELETE FROM submissions WHERE created_at <= ?", cutoff),
        query(`INSERT INTO submissions (id, client_id, created_at)
               SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM submissions WHERE client_id = ?) < 3`,
          id, clientId, now, clientId),
        query(`INSERT INTO questions (id, text, author, created_at)
               SELECT id, ?, ?, created_at FROM submissions WHERE id = ?`, text, author, id),
      ]);
      return result.meta.changes ? id : null;
    },
    async toggleUpvote(id: string, clientId: string) {
      // Workshop exercise: the second tap should remove the attendee's vote.
      const result = await query(
        `INSERT INTO upvotes (question_id, client_id)
         SELECT id, ? FROM questions WHERE id = ? ON CONFLICT DO NOTHING`, clientId, id,
      ).run();
      return !!result.meta.changes;
    },
  };
}
