-- Verb IDs are language-specific. A cleared rating keeps its revision for stale writers.
CREATE TABLE learning_verb_levels (
  user_id text NOT NULL REFERENCES learning_users(id) ON DELETE CASCADE,
  verb_id text NOT NULL,
  level text CHECK (level IN ('learn', 'review', 'known')),
  revision integer NOT NULL CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id, verb_id)
);
