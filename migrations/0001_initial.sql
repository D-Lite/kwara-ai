PRAGMA foreign_keys = ON;

CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  author TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  answered INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE submissions (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX submissions_client_time ON submissions (client_id, created_at);
CREATE INDEX submissions_time ON submissions (created_at);

CREATE TABLE upvotes (
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  PRIMARY KEY (question_id, client_id)
);

CREATE TABLE polls (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  is_open INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX one_open_poll ON polls (is_open) WHERE is_open = 1;

CREATE TABLE poll_options (
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  id TEXT NOT NULL,
  label TEXT NOT NULL,
  PRIMARY KEY (poll_id, id)
);

CREATE TABLE votes (
  poll_id TEXT NOT NULL,
  option_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  PRIMARY KEY (poll_id, client_id),
  FOREIGN KEY (poll_id, option_id) REFERENCES poll_options(poll_id, id) ON DELETE CASCADE
);
CREATE INDEX votes_option ON votes (poll_id, option_id);
