import type { LearningLanguage } from '../../contracts';

/** These are register contrasts for reflection. A phrase match is not a judgment about intent. */
type Contrast = readonly [excerpt: RegExp, alternative: string, note: string];
const contrasts: Record<LearningLanguage, Contrast[]> = {
  en: [
    [/\bI think you(?:’re|'re| are) wrong\b/iu, 'I’m not entirely convinced that’s the case.', 'Si querés bajar la tensión, podés cuestionar la idea sin poner el foco en la otra persona.'],
    [/\bI disagree\b/iu, 'I see where you’re coming from. I read it differently, though.', 'Reconocer primero la perspectiva ajena puede abrir espacio para el desacuerdo.'],
    [/\byou should\b/iu, 'Would it help if you…?', 'Ante un problema personal, ofrecer una posibilidad deja más margen que dar una instrucción.'],
    [/\bwhat do you think\b/iu, 'How does that sit with you?', 'La alternativa invita a hablar de cómo le cae la idea, además de pedir una opinión.'],
    [/\bI think\b/iu, 'The way I see it, …', 'Probá presentar la opinión como tu lectura personal de la situación.'],
    [/\bI (?:really )?like\b/iu, 'What appeals to me is…', 'Para explicar un gusto, podés poner el foco en el rasgo que te atrae.'],
  ],
  fr: [
    [/\btu as tort\b/iu, 'Je ne suis pas tout à fait de cet avis.', 'La alternativa expresa una reserva sobre la idea y evita señalar directamente a la persona.'],
    [/\bje ne suis pas d[’']accord\b/iu, 'Je vois ce que tu veux dire. Cela dit, je le vois autrement.', 'Reconocer el punto de vista de la otra persona suaviza el desacuerdo.'],
    [/\btu devrais\b/iu, 'Et si tu essayais de… ?', 'La pregunta deja más margen para aceptar o rechazar el consejo.'],
    [/\btu en penses quoi\b/iu, 'Et toi, comment tu le sens ?', 'La segunda pregunta se interesa también por la reacción emocional.'],
    [/\bje pense que\b/iu, 'J’ai l’impression que…', 'Presentar la idea como una impresión deja espacio para que te corrijan.'],
    [/\bj[’']aime\b/iu, 'Ce qui me plaît, c’est…', 'La nueva estructura deja el foco en el aspecto concreto que te atrae.'],
  ],
  pt: [
    [/\bvocê est[áa] errad[ao]\b/iu, 'Não sei se é bem assim.', 'En una charla informal, esta expresión permite poner en duda una idea con tacto.'],
    [/\b(?:eu )?discordo\b/iu, 'Entendo o seu lado, mas vejo de outro jeito.', 'Reconocer primero el punto de vista ajeno puede hacer más fácil el desacuerdo.'],
    [/\bvocê (?:devia|deveria)\b/iu, 'E se você tentasse…?', 'Convertir el consejo en pregunta deja más margen para decidir.'],
    [/\bo que você acha\b/iu, 'Como isso soa pra você?', 'La alternativa invita a decir cómo cae la propuesta, además de pedir una opinión.'],
    [/\b(?:eu )?acho que\b/iu, 'Do meu ponto de vista, …', 'Esta opción marca que es tu interpretación y le da un tono más reflexivo.'],
    [/\b(?:eu )?gosto de\b/iu, 'O que me atrai é…', 'Podés explicar qué aspecto concreto te atrae en vez de mencionar solo el gusto.'],
  ],
};

export function toneExample(language: LearningLanguage, replies: readonly string[]) {
  for (const [pattern, alternative, note] of contrasts[language]) {
    const matches = replies.flatMap((answer, index) => {
      const match = pattern.exec(answer);
      return match ? [{ quote: match[0], index }] : [];
    });
    if (matches[0]) return { ...matches[0], alternative, note, count: matches.length };
  }
}
