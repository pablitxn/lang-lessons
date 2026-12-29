/** A contiguous selection in the learner's draft, with UTF-16 textarea offsets. */
export interface PassageNote {
  start: number;
  text: string;
  correction?: string;
  hint: string;
  starter?: boolean;
}
