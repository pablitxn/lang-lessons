-- Preserve existing sessions and keep the new role plays exclusive to French.
ALTER TABLE learning_sessions
  DROP CONSTRAINT learning_sessions_mode_check,
  ADD CONSTRAINT learning_sessions_mode_check CHECK (
    mode IN ('verb-image', 'verb-visible', 'sentence') OR (mode = 'situations' AND language = 'fr')
  );
