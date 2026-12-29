-- The language remains part of the session key. Preserve existing rows and IDs.
ALTER TABLE learning_sessions
  DROP CONSTRAINT learning_sessions_language_check,
  DROP CONSTRAINT learning_sessions_mode_check,
  ADD CONSTRAINT learning_sessions_language_check CHECK (language IN ('en', 'fr', 'pt')),
  ADD CONSTRAINT learning_sessions_mode_check CHECK (
    mode IN ('verb-image', 'verb-visible', 'sentence') OR (mode = 'situations' AND language IN ('fr', 'pt'))
  );
