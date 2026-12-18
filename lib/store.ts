import type { Poll, Question, SummitState, HostState } from "./model";

type QuestionRow = Omit<Question, "pinned" | "answered"> & {
  pinned: number;
  answered: number;
  voted: number;
};
type PollRow = Omit<Poll, "isOpen" | "options"> & { isOpen: number };
type OptionRow = Poll["options"][number] & { pollId: string };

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

  function polls(openOnly: boolean) {
    const where = openOnly ? "WHERE is_open = 1" : "";
    return [
      query(`SELECT id, question, is_open AS isOpen, created_at AS createdAt
             FROM polls ${where} ORDER BY created_at DESC, id`),
      query(`SELECT o.poll_id AS pollId, o.id, o.label, COUNT(v.client_id) AS votes
             FROM poll_options o JOIN polls p ON p.id = o.poll_id
             LEFT JOIN votes v ON v.poll_id = o.poll_id AND v.option_id = o.id
             ${where} GROUP BY o.poll_id, o.id ORDER BY o.position`),
    ];
  }

  function readQuestions(rows: unknown[]): Question[] {
    return (rows as QuestionRow[]).map(({ id, text, author, createdAt, pinned, answered, upvotes }) =>
      ({ id, text, author, createdAt, pinned: !!pinned, answered: !!answered, upvotes }));
  }

  function readPolls(rows: unknown[], options: unknown[]): Poll[] {
    const grouped = new Map<string, Poll["options"]>();
    for (const { pollId, ...option } of options as OptionRow[]) {
      const entries = grouped.get(pollId) ?? [];
      entries.push(option);
      grouped.set(pollId, entries);
    }
    return (rows as PollRow[]).map((poll) =>
      ({ ...poll, isOpen: !!poll.isOpen, options: grouped.get(poll.id) ?? [] }));
  }

  return {
    async state(clientId: string): Promise<SummitState> {
      const [q, p, o, v] = await db.batch([
        questions(clientId), ...polls(true),
        query(`SELECT poll_id AS pollId, option_id AS optionId FROM votes
               WHERE client_id = ? AND poll_id = (SELECT id FROM polls WHERE is_open = 1)`, clientId),
      ]);
      return {
        questions: readQuestions(q.results),
        activePoll: readPolls(p.results, o.results)[0] ?? null,
        upvotedQuestionIds: (q.results as QuestionRow[]).filter((row) => row.voted).map((row) => row.id),
        votedPollOptions: Object.fromEntries((v.results as { pollId: string; optionId: string }[])
          .map(({ pollId, optionId }) => [pollId, optionId])),
      };
    },
    async hostState(): Promise<HostState> {
      const [q, p, o] = await db.batch([questions(""), ...polls(false)]);
      return { questions: readQuestions(q.results), polls: readPolls(p.results, o.results) };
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
      const [inserted, removed] = await db.batch([
        query(`INSERT INTO upvotes (question_id, client_id)
               SELECT id, ? FROM questions WHERE id = ? ON CONFLICT DO NOTHING`, clientId, id),
        query("DELETE FROM upvotes WHERE question_id = ? AND client_id = ? AND changes() = 0", id, clientId),
      ]);
      return !!(inserted.meta.changes || removed.meta.changes);
    },
    async vote(id: string, optionId: string, clientId: string) {
      const [inserted, existing] = await db.batch([
        query(`INSERT INTO votes (poll_id, option_id, client_id)
               SELECT p.id, o.id, ? FROM polls p JOIN poll_options o ON o.poll_id = p.id
               WHERE p.id = ? AND p.is_open = 1 AND o.id = ? ON CONFLICT DO NOTHING`, clientId, id, optionId),
        query(`SELECT 1 FROM votes v JOIN polls p ON p.id = v.poll_id
               JOIN poll_options o ON o.poll_id = p.id
               WHERE v.poll_id = ? AND v.client_id = ? AND p.is_open = 1 AND o.id = ?`, id, clientId, optionId),
      ]);
      return inserted.meta.changes ? 201 : existing.results.length ? 409 : 400;
    },
    async createPoll(question: string, options: string[], open: boolean) {
      const id = crypto.randomUUID();
      await db.batch([
        query("INSERT INTO polls (id, question, created_at) VALUES (?, ?, ?)", id, question, new Date().toISOString()),
        ...options.map((label, index) => query(
          "INSERT INTO poll_options (poll_id, id, position, label) VALUES (?, ?, ?, ?)",
          id, `opt_${index + 1}`, index, label)),
        ...(open ? [
          query("UPDATE polls SET is_open = 0 WHERE is_open = 1"),
          query("UPDATE polls SET is_open = 1 WHERE id = ?", id),
        ] : []),
      ]);
      return id;
    },
    async setPoll(id: string, open: boolean) {
      const [, result] = await db.batch([
        query(`UPDATE polls SET is_open = 0 WHERE is_open = 1 AND id != ?
               AND ? = 1 AND EXISTS (SELECT 1 FROM polls WHERE id = ?)`, id, Number(open), id),
        query("UPDATE polls SET is_open = ? WHERE id = ?", Number(open), id),
      ]);
      return !!result.meta.changes;
    },
    async moderate(id: string, updates: { pinned?: boolean; answered?: boolean }) {
      const result = await query(
        "UPDATE questions SET pinned = COALESCE(?, pinned), answered = COALESCE(?, answered) WHERE id = ?",
        updates.pinned === undefined ? null : Number(updates.pinned),
        updates.answered === undefined ? null : Number(updates.answered), id,
      ).run();
      return !!result.meta.changes;
    },
    async deleteQuestion(id: string) {
      return !!(await query("DELETE FROM questions WHERE id = ?", id).run()).meta.changes;
    },
    async deletePoll(id: string) {
      return !!(await query("DELETE FROM polls WHERE id = ?", id).run()).meta.changes;
    },
  };
}
