INSERT OR IGNORE INTO questions (id, text, author, pinned, created_at) VALUES
  ('demo-question-1', 'How do you decide whether an AI tool is right for a task?', 'Demo attendee', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('demo-question-2', 'What is one thing we can practise after the summit?', 'Demo attendee', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
