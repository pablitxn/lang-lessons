import type { Tense } from '../contracts';

export function authoredTense(value: string): Tense {
  switch (value) {
    case 'present_simple': return 'present-simple';
    case 'present_continuous': return 'present-continuous';
    case 'present_perfect': return 'present-perfect';
    case 'present_perfect_continuous': return 'present-perfect-continuous';
    case 'past_simple': return 'past-simple';
    case 'past_continuous': return 'past-continuous';
    case 'past_perfect': return 'past-perfect';
    case 'past_perfect_continuous': return 'past-perfect-continuous';
    case 'future_simple': return 'future-simple';
    case 'future_going_to': return 'future-going-to';
    case 'future_continuous': return 'future-continuous';
    case 'future_perfect': return 'future-perfect';
    case 'future_perfect_continuous': return 'future-perfect-continuous';
    default: throw new Error(`Unsupported authored tense: ${value}`);
  }
}
