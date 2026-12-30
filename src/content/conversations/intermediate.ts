import type { Copy, Episode, Suite, WordCard } from './types';

function guessing(t: Copy, card: WordCard, example: string): Episode {
  return {
    id: 'taboo-' + card.word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(),
    title: card.word, word: card,
    mission: t('Help me guess the word without saying it or the three crossed-out words.',
      'Fais-moi deviner le mot sans le dire ni utiliser les trois mots barrés.',
      'Faça com que eu adivinhe a palavra sem dizer o nome dela nem as três palavras riscadas.'),
    turns: [
      ['Alex', t('Give me two clues. What happens there?', 'Donne-moi deux indices. Qu’est-ce qui s’y passe ?', 'Me dê duas pistas. O que acontece lá?')],
      ['Alex', t('What would I find there?', 'Qu’est-ce que j’y trouverais ?', 'O que eu encontraria lá?')],
      ['Alex', t('One last clue. What do people do there?', 'Un dernier indice. Que font les gens là-bas ?', 'Uma última pista. O que as pessoas fazem lá?')],
    ],
    hint: 'Pensá en un objeto típico y en una acción. Podés combinar pistas de varios turnos.',
    example, takeaway: 'El juego guiado busca dos pistas distintas de su lista. Si usaste otros sinónimos, compará tu idea con el ejemplo.',
  };
}

function minute(t: Copy, id: string, title: string, prompt: string, example: string): Episode {
  return {
    id, title, mission: t('Talk for a minute. Try a reason, a concrete example and a closing thought.',
      'Parle pendant une minute. Donne une raison, un exemple concret et une conclusion.',
      'Fale por um minuto. Tente dar um motivo, um exemplo concreto e uma conclusão.'),
    turns: [['Sophie', prompt]], hint: 'Si te quedás en blanco, contá la última vez que te pasó algo parecido.',
    example, takeaway: 'Escuchá tu grabación o releé lo que escribiste. ¿Se entiende qué te pasó y por qué te importa?',
  };
}

export function intermediate(t: Copy): Suite<0> {
  const story = t('Connect the three photos in order. Start with the first and let the next two change your story.',
    'Relie les trois photos dans l’ordre. Commence par la première et laisse les deux autres changer ton histoire.',
    'Ligue as três fotos na ordem. Comece pela primeira e deixe as outras duas mudarem sua história.');
  const listen = t('Listen to both people, then explain what happened in your own words.',
    'Écoute les deux personnes, puis raconte la scène avec tes propres mots.',
    'Ouça as duas pessoas e depois conte o que aconteceu com suas próprias palavras.');
  const groups = (...words: string[]) => words.map(group => group.split(' '));
  return {
    story: {
      title: t('Picture a story', 'En trois photos', 'História em três fotos'),
      description: t('Link three photos, then handle a surprise.', 'Relie trois photos et improvise la suite.', 'Conecte três fotos e improvise com uma surpresa.'),
      episodes: [
        {
          id: 'portrait', title: t('The portrait', 'Le portrait', 'O retrato'), mission: story,
          photos: ['pexels-375801', 'pexels-12453596', 'pexels-6991806'],
          turns: [
            ['Sophie', t('Who is waiting by the sea, and for whom?', 'Qui attend au bord de la mer, et qui doit venir ?', 'Quem está esperando à beira-mar e por quem?')],
            ['Emma', t('A stranger sketches a face. You recognize it. Whose is it?', 'Quelqu’un dessine un visage que tu reconnais. C’est qui ?', 'Alguém desenha um rosto que você reconhece. De quem é?')],
            ['Sophie', t('Snap! The pencil breaks just as the real person arrives. What happens next?', 'Crac ! Le crayon se casse au moment où la personne arrive. Et ensuite ?', 'O lápis quebra bem na hora em que a pessoa chega. E agora?')],
          ],
          hint: 'Usá el pasado para describir la espera y después contá qué la interrumpió.',
          example: t('I was waiting for my sister when I saw someone drawing her face.', 'J’attendais ma sœur quand j’ai vu quelqu’un dessiner son visage.', 'Eu estava esperando minha irmã quando vi alguém desenhando o rosto dela.'),
          takeaway: 'Una acción en curso le da contexto al acontecimiento que cambia la historia.',
        },
        {
          id: 'party', title: t('A garden party', 'La fête au jardin', 'Festa no jardim'), mission: story,
          photos: ['pexels-16934236', 'pexels-149931', 'pexels-6528048'],
          turns: [
            ['Emma', t('What is everyone celebrating in the garden?', 'Qu’est-ce qu’on fête dans le jardin ?', 'O que o pessoal está comemorando no jardim?')],
            ['James', t('A water balloon bursts over the food. Who was the real target?', 'Une bombe à eau éclate sur le buffet. Qui visait-on ?', 'Um balão de água estoura em cima da comida. Quem era o alvo?')],
            ['Emma', t('Somehow a dog saves the day. Tell me how!', 'Un chien sauve la fête. Comment a-t-il fait ?', 'De algum jeito, um cachorro salva a festa. Como foi?')],
          ],
          hint: 'Contá qué salió mal y usá la última foto para darle un final inesperado.',
          example: t('We were about to cut the cake when the balloon burst.', 'On allait couper le gâteau quand le ballon a éclaté.', 'A gente ia cortar o bolo quando o balão estourou.'),
          takeaway: 'La idea de estar a punto de hacer algo prepara al oyente para una interrupción.',
        },
      ],
    },
    listen: {
      title: t('What happened?', 'Que s’est-il passé ?', 'O que aconteceu?'),
      description: t('Listen for the detail that changes the plan.', 'Écoute et repère ce qui change le plan.', 'Ouça e descubra o que mudou os planos.'),
      episodes: [
        {
          id: 'filming', title: t('The message', 'Le message', 'A mensagem'), mission: listen,
          opening: [
            ['Emma', t('I thought we were filming in the park at six.', 'Je croyais qu’on tournait au parc à six heures.', 'Achei que a gente ia gravar no parque às seis.')],
            ['James', t('We were. Did you see my message about the rain?', 'C’était prévu. Tu as vu mon message pour la pluie ?', 'Era o plano. Você viu minha mensagem sobre a chuva?')],
            ['Emma', t('My phone died on the bus. Are we cancelling?', 'Mon téléphone s’est éteint dans le bus. On annule ?', 'Meu celular descarregou no ônibus. Vamos cancelar?')],
            ['James', t('No, meet me in the studio at seven. Bring the lights!', 'Non, rejoins-moi au studio à sept heures. Apporte les projecteurs !', 'Não, me encontra no estúdio às sete. Traz as luzes!')],
          ],
          turns: [
            ['Sophie', t('Why did they miss each other?', 'Pourquoi se sont-ils ratés ?', 'Por que eles se desencontraram?')],
            ['Sophie', t('Leave a message for the rest of the crew with the new plan.', 'Laisse un message à l’équipe pour expliquer le nouveau plan.', 'Deixe um recado para a equipe com o novo plano.')],
          ],
          hint: 'Separá la causa del cambio de la razón por la que Emma no se enteró.',
          example: t('Rain forced them indoors. Her phone died, so she missed the update.', 'La pluie les a obligés à rentrer. Elle n’avait plus de batterie et a raté le message.', 'A chuva mudou os planos. O celular dela descarregou e ela não viu a mensagem.'),
          takeaway: 'La lluvia obliga a cambiar de lugar. El equipo se reúne a las siete en el estudio y Emma lleva las luces.',
        },
        {
          id: 'keys', title: t('The spare key', 'Le double des clés', 'A chave reserva'), mission: listen,
          opening: [
            ['Sophie', t('Please tell me you still have my spare key.', 'Dis-moi que tu as encore mon double.', 'Por favor, me diz que ainda está com minha chave reserva.')],
            ['Alex', t('I gave it to Emma when she fed your cat.', 'Je l’ai donné à Emma quand elle a nourri ton chat.', 'Deixei com a Emma quando ela foi dar comida pro seu gato.')],
            ['Sophie', t('She’s at work until midnight!', 'Elle travaille jusqu’à minuit !', 'Ela trabalha até meia-noite!')],
            ['Alex', t('She left it with the baker downstairs. Hurry, he closes in ten minutes.', 'Elle l’a laissé chez le boulanger en bas. Dépêche-toi, il ferme dans dix minutes.', 'Ela deixou na padaria lá embaixo. Corre, fecha em dez minutos.')],
          ],
          turns: [
            ['James', t('Who had the key, and why?', 'Qui avait la clé et pourquoi ?', 'Quem estava com a chave e por quê?')],
            ['James', t('What should Sophie do now? Why the rush?', 'Que doit faire Sophie maintenant ? Pourquoi se dépêcher ?', 'O que a Sophie precisa fazer agora? Por que a pressa?')],
          ],
          hint: 'Seguí el recorrido de la llave de mano en mano.',
          example: t('Emma left the key at the bakery, which is about to close.', 'Emma a laissé la clé à la boulangerie qui va bientôt fermer.', 'A Emma deixou a chave na padaria, que já vai fechar.'),
          takeaway: 'Alex se la dio a Emma para que alimentara al gato. Sophie tiene diez minutos para llegar a la panadería.',
        },
      ],
    },
    taboo: {
      title: t('Forbidden words', 'Mots interdits', 'Palavras proibidas'),
      description: t('Get your partner to guess from clues.', 'Fais deviner un lieu en donnant des indices.', 'Dê pistas para a outra pessoa adivinhar o lugar.'),
      episodes: [
        guessing(t, {
          word: t('Airport', 'Aéroport', 'Aeroporto'),
          forbidden: [t('plane', 'avion', 'avião'), t('travel', 'voyage', 'viagem'), t('flight', 'vol', 'voo')],
          clues: groups(t('passport passports', 'passeport passeports', 'passaporte passaportes'), t('luggage suitcase bags baggage', 'bagages valise valises', 'bagagem malas mala bagagens'), t('security customs', 'douane sécurité', 'segurança alfândega'), t('gate board boarding', 'porte embarquement', 'portão embarque'), t('runway pilots pilot', 'piste pilote', 'pista piloto')),
        }, t('You show a passport and hand over your luggage.', 'On montre son passeport et on dépose ses bagages.', 'Você mostra o passaporte e despacha as malas.')),
        guessing(t, {
          word: t('Library', 'Bibliothèque', 'Biblioteca'),
          forbidden: [t('book', 'livre', 'livro'), t('read', 'lire', 'ler'), t('quiet', 'silence', 'silêncio')],
          clues: groups(t('borrow return loan', 'emprunte emprunter rendre', 'emprestado emprestados devolver empréstimo'), t('shelves shelf', 'étagères rayons', 'estantes prateleiras'), t('study students', 'étudier étudiants', 'estudar alunos'), t('card membership', 'carte abonnement', 'cartão carteirinha'), t('novel novels magazines', 'roman romans revues', 'romance romances revistas')),
        }, t('I need a card to borrow novels.', 'J’ai besoin d’une carte pour emprunter des romans.', 'Preciso da carteirinha para pegar romances emprestados.')),
        guessing(t, {
          word: t('Beach', 'Plage', 'Praia'),
          forbidden: [t('sea', 'mer', 'mar'), t('sand', 'sable', 'areia'), t('sun', 'soleil', 'sol')],
          clues: groups(t('waves wave surf', 'vagues vague surf', 'ondas onda surfe'), t('swim swimming', 'nager nage baigner', 'nadar natação mergulhar'), t('towel towels', 'serviette serviettes', 'toalha toalhas'), t('shells shell', 'coquillages coquillage', 'conchas concha'), t('lifeguard umbrella', 'sauveteur parasol', 'guarda salva')),
        }, t('You lie on a towel and listen to the waves.', 'On s’allonge sur une serviette pour écouter les vagues.', 'Você deita na toalha e ouve as ondas.')),
      ],
    },
    minute: {
      title: t('One minute', 'Une minute', 'Um minuto'),
      description: t('Take the floor for sixty seconds.', 'Garde la parole pendant soixante secondes.', 'Fale por sessenta segundos sem perder o fio.'),
      episodes: [
        minute(t, 'ordinary', t('A small pleasure', 'Un petit plaisir', 'Um pequeno prazer'), t('Which ordinary moment would you miss if you moved away?', 'Quel petit moment du quotidien te manquerait si tu partais vivre ailleurs ?', 'De que momento do dia a dia você sentiria falta se mudasse de cidade?'), t('I’d miss knowing exactly when the bread comes out of the oven.', 'Ça me manquerait de savoir exactement quand le pain sort du four.', 'Eu sentiria falta de saber a hora exata em que o pão sai do forno.')),
        minute(t, 'changed', t('A change of heart', 'Un changement d’avis', 'Mudança de opinião'), t('What did you use to dislike that you now enjoy?', 'Qu’est-ce que tu détestais avant et que tu adores maintenant ?', 'Do que você não gostava antes e hoje adora?'), t('I used to hate getting up early, until I started running.', 'Avant, je détestais me lever tôt, jusqu’au jour où je me suis mis à courir.', 'Eu odiava acordar cedo, até começar a correr.')),
        minute(t, 'gift', t('A gift of time', 'Une heure en plus', 'Uma hora a mais'), t('What would you do with one extra hour every day?', 'Que ferais-tu avec une heure de plus chaque jour ?', 'O que você faria com uma hora a mais por dia?'), t('I’d spend it learning how to cook with my grandmother.', 'Je la passerais à apprendre à cuisiner avec ma grand-mère.', 'Eu passaria essa hora aprendendo a cozinhar com a minha avó.')),
      ],
    },
  };
}
