import { Icon } from '../../ui/Icon';

export type CursorStack = readonly (string | null)[];

export function Paging({ name, cursors, next, onChange }: {
  name: string; cursors: CursorStack; next: string | null; onChange: (value: CursorStack) => void;
}) {
  if (cursors.length === 1 && next === null) return null;
  const repeated = next !== null && cursors.includes(next);
  return <nav className="teacher-paging" aria-label={`${name} pages`}>
    <button type="button" aria-label={`Previous ${name}`} disabled={cursors.length === 1}
      onClick={() => onChange(cursors.slice(0, -1))}><Icon name="arrowLeft" size={16} />Previous</button>
    <span>Page {cursors.length}</span>
    <button type="button" aria-label={`Next ${name}`} disabled={!next || repeated}
      onClick={() => { if (next && !repeated) onChange([...cursors, next]); }}>Next<Icon name="arrowRight" size={16} /></button>
    {repeated && <p role="alert">The next page could not be verified. No repeated request was sent.</p>}
  </nav>;
}
