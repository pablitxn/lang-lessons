import type { Tense } from '../../contracts';

interface Diagram {
  points?: number[];
  duration?: [number, number];
  link?: [number, number];
  reference?: number;
  label: string;
  at: number;
}

// The geometry belongs to the scene, not to every possible use of the tense.
// Now is at 50. The second marker is a reference event or deadline.
const diagrams: Record<Tense, Diagram> = {
  'present-simple': { points: [8, 22, 36, 50, 64, 78, 92], label: 'Cada mañana', at: 50 },
  'present-continuous': { duration: [31, 68], label: 'En curso', at: 50 },
  'present-perfect': { points: [23], link: [23, 50], reference: 50, label: 'Lápiz roto', at: 23 },
  'present-perfect-continuous': { duration: [12, 50], label: 'Media hora', at: 31 },
  'past-simple': { points: [25], label: 'Ayer', at: 25 },
  'past-continuous': { duration: [6, 44], reference: 25, label: 'Llamada', at: 25 },
  'past-perfect': { points: [10], link: [10, 36], reference: 36, label: 'Me di vuelta', at: 36 },
  'past-perfect-continuous': { duration: [6, 34], reference: 34, label: 'Regreso', at: 34 },
  'future-simple': { points: [79], link: [50, 79], reference: 50, label: 'Oferta', at: 50 },
  'future-going-to': { points: [72], link: [50, 72], reference: 50, label: 'Largada', at: 72 },
  'future-continuous': { duration: [56, 94], reference: 75, label: 'Medianoche', at: 75 },
  'future-perfect': { points: [64], link: [64, 84], reference: 84, label: 'Mediodía', at: 84 },
  'future-perfect-continuous': { duration: [26, 81], reference: 81, label: 'Dos horas', at: 54 },
  'pt-presente': { points: [8, 22, 36, 50, 64, 78, 92], label: 'Todo sábado', at: 50 },
  'pt-progressivo': { duration: [28, 73], label: 'Em andamento', at: 50 },
  'pt-perfeito': { points: [27], label: 'O balão estourou', at: 27 },
  'pt-imperfeito': { points: [7, 16, 25, 34, 43], label: 'Aos domingos', at: 25 },
  'pt-recente': { points: [43], label: 'Quebrou agora', at: 43 },
  'pt-mais-que-perfeito': { points: [13], link: [13, 36], reference: 36, label: 'Ligação', at: 36 },
  'pt-futuro-proximo': { points: [67], link: [50, 67], reference: 50, label: 'Largada', at: 67 },
  'pt-futuro': { points: [76], link: [50, 76], reference: 50, label: 'Em instantes', at: 76 },
  'pt-futuro-composto': { points: [66], link: [66, 85], reference: 85, label: 'Meio-dia', at: 85 },
  'pt-condicional': { label: 'Compra possível', at: 72 },
  'pt-subjuntivo-presente': { reference: 50, label: 'Desejo', at: 50 },
  'pt-subjuntivo-imperfeito': { label: 'Hipótese', at: 72 },
  'pt-subjuntivo-futuro': { reference: 68, link: [68, 87], points: [87], label: 'Fim da tarefa', at: 68 },
  'fr-present': { duration: [12, 50], label: 'Une heure', at: 31 },
  'fr-passe-compose': { points: [27], label: 'Le ballon éclate', at: 27 },
  'fr-imparfait': { points: [6, 15, 24, 33, 42], label: 'Chaque dimanche', at: 24 },
  'fr-futur-proche': { points: [69], link: [50, 69], reference: 50, label: 'Départ', at: 69 },
  'fr-futur-simple': { points: [77], link: [50, 77], reference: 50, label: 'Dans 5 minutes', at: 77 },
  'fr-conditionnel-present': { label: 'Achat possible', at: 72 },
  'fr-passe-recent': { points: [43], label: 'L’assiette se casse', at: 43 },
  'fr-plus-que-parfait': { points: [11], link: [11, 35], reference: 35, label: 'Appel', at: 35 },
  'fr-futur-anterieur': { points: [67], link: [67, 84], reference: 84, label: 'Midi', at: 84 },
};

export function Timeline({ tense, caption }: { tense: Tense; caption: string }) {
  const { points, duration, reference, link, label, at } = diagrams[tense];
  const hypothetical = ['fr-conditionnel-present', 'pt-condicional', 'pt-subjuntivo-presente', 'pt-subjuntivo-imperfeito'].includes(tense);
  const pt = tense.startsWith('pt-');
  const fr = tense.startsWith('fr-');
  return <figure className="resource-time">
    <div aria-hidden="true">
      <div className="resource-track">
        <span className="resource-time-label" style={{ left: `clamp(22%, ${at}%, 78%)` }}>{label}</span>
        <svg width="100%" height="54" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="0" x2="100%" y1="32" y2="32" opacity=".4" />
          <line x1="50%" x2="50%" y1="13" y2="52" strokeDasharray="3 3" />
          {duration && <line x1={duration[0] + '%'} x2={duration[1] + '%'} y1="32" y2="32" strokeWidth="10" strokeLinecap="round" />}
          {link && <line x1={link[0] + '%'} x2={link[1] + '%'} y1="32" y2="32" strokeWidth="4" strokeDasharray="5 3" />}
          {points?.map(point => <circle key={point} cx={point + '%'} cy="32" r="6" fill="currentColor" stroke="var(--paper)" />)}
          {reference && <circle cx={reference + '%'} cy="32" r="7" fill="#ffda71" stroke="var(--ink)" />}
          {hypothetical && <>
            <line x1="50%" x2="72%" y1="32" y2="9" strokeDasharray="4 4" />
            <circle cx="72%" cy="9" r="6" fill="#ffda71" stroke="var(--ink)" />
          </>}
        </svg>
        <IconTip />
      </div>
      <div className="resource-scale"><span>{pt ? 'Passado' : fr ? 'Passé' : 'Pasado'}</span><strong>{pt ? 'Agora' : fr ? 'Maintenant' : 'Ahora'}</strong><span>{fr ? 'Futur' : 'Futuro'}</span></div>
    </div>
    <figcaption lang="es">{caption}</figcaption>
  </figure>;
}

function IconTip() {
  return <svg width="12" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M2 1l8 7-8 7"/>
  </svg>;
}
