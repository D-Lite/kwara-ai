INSERT OR IGNORE INTO questions (id, text, author, pinned, created_at) VALUES
  ('demo-question-1', 'How do you decide whether an AI tool is right for a task?', 'Demo attendee', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('demo-question-2', 'What is one thing we can practise after the summit?', 'Demo attendee', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
INSERT OR IGNORE INTO polls (id, question, created_at) VALUES
  ('demo-poll', 'Which topic should we explore next?', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
INSERT OR IGNORE INTO poll_options (poll_id, position, id, label) VALUES
  ('demo-poll', 0, 'opt_1', 'Writing prompts'),
  ('demo-poll', 1, 'opt_2', 'Testing AI output'),
  ('demo-poll', 2, 'opt_3', 'Building with AI');
