import type { Copy, Episode, Suite } from './types';

function register(t: Copy, id: string, title: string, mission: string, versions: string[]): Episode {
  return {
    id, title, mission, versions,
    turns: [
      ['Emma', t('Casual · Text a close friend.', 'Familier · Écris à une amie proche.', 'Informal · Mande uma mensagem para uma amiga.')],
      ['James', t('Professional · Speak to a colleague in a meeting.', 'Professionnel · Parle à un collègue en réunion.', 'Profissional · Fale com um colega em uma reunião.')],
      ['Sophie', t('Diplomatic · Protect the relationship.', 'Diplomatique · Préserve la relation.', 'Diplomático · Preserve a relação.')],
      ['Alex', t('Firm · Leave no room for doubt.', 'Ferme · Ne laisse aucun doute.', 'Firme · Não deixe margem para dúvida.')],
    ],
    hint: 'Conservá la intención. Cambiá la cercanía, cuánto justificás tu postura y el grado de certeza.',
    example: versions[2]!, takeaway: 'Compará las cuatro versiones. ¿En cuál sería más fácil disentir sin sentirse atacado? ¿Cuál deja más claro el límite?',
  };
}

export function advanced(t: Copy): Suite<1> {
  const debate = t('Take a position and defend it. Expect a counterexample and a change of sides.',
    'Défends ton avis. Prépare-toi à un contre-exemple et à changer de camp.',
    'Defenda sua opinião. Prepare-se para um contraexemplo e uma troca de lado.');
  const mystery = t('Question both witnesses. Spot the contradiction and propose a way to check your theory.',
    'Interroge les deux témoins. Repère la contradiction et propose un moyen de vérifier ton hypothèse.',
    'Interrogue as duas testemunhas. Ache a contradição e proponha uma forma de verificar sua hipótese.');
  return {
    debate: {
      title: t('Take a stand', 'À toi de défendre', 'Defenda sua posição'),
      description: t('Argue both sides of a dilemma.', 'Défends les deux côtés d’un dilemme.', 'Argumente dos dois lados de um dilema.'),
      episodes: [
        {
          id: 'group', title: t('Always available?', 'Toujours disponible ?', 'Sempre disponível?'), mission: debate,
          turns: [
            ['James', t('Is it rude to mute your family group chat? Pick a side.', 'Est-ce malpoli de mettre le groupe familial en sourdine ? Prends position.', 'É falta de educação silenciar o grupo da família? Escolha um lado.')],
            ['Emma', t('What if it’s also where your grandmother asks for help? Where’s the limit?', 'Et si c’était aussi là que ta grand-mère demandait de l’aide ? Où est la limite ?', 'E se for lá que sua avó pede ajuda? Qual é o limite?')],
            ['James', t('Switch sides. What’s the strongest case against what you just said?', 'Change de camp. Quel est le meilleur argument contre ce que tu viens de dire ?', 'Agora troque de lado. Qual é o melhor argumento contra o que você acabou de dizer?')],
            ['Sophie', t('Find one rule the whole family could live with.', 'Propose une règle qui conviendrait à toute la famille.', 'Proponha uma regra que funcione para todo mundo.')],
          ],
          hint: 'Reconocé primero una parte válida del argumento contrario. Después explicá en qué caso no se aplicaría.',
          example: t('I take your point about emergencies, but a group chat is a risky way to ask for urgent help.', 'Je comprends ton argument sur les urgences, mais compter sur un groupe pour appeler à l’aide, c’est risqué.', 'Entendo o que você diz sobre emergências, mas depender de um grupo para pedir socorro é arriscado.'),
          takeaway: 'Hacer una concesión explícita demuestra que escuchaste sin obligarte a abandonar tu postura.',
        },
        {
          id: 'office', title: t('One day at the office', 'Un jour au bureau', 'Um dia no escritório'), mission: debate,
          turns: [
            ['James', t('Should a remote team have to meet in person once a week?', 'Faut-il obliger une équipe en télétravail à se voir une fois par semaine ?', 'Uma equipe remota deveria ser obrigada a se reunir presencialmente uma vez por semana?')],
            ['Emma', t('A new hire feels isolated. A parent has a two-hour commute. Who decides?', 'Une recrue se sent seule. Un parent a deux heures de trajet. Qui décide ?', 'Uma pessoa nova se sente isolada. Outra leva duas horas até o trabalho. Quem decide?')],
            ['James', t('Now make the best case for the opposite policy.', 'Maintenant, défends au mieux la position inverse.', 'Agora defenda da melhor forma possível a política oposta.')],
            ['Sophie', t('Name one result that would change your mind after a month.', 'Quel résultat te ferait changer d’avis après un mois ?', 'Que resultado faria você mudar de ideia depois de um mês?')],
          ],
          hint: 'Elegí un criterio concreto, como tiempo de traslado o integración, y explicá a quién beneficia.',
          example: t('I’d reconsider if new hires were still struggling after a month.', 'Je reverrais ma position si les recrues étaient encore en difficulté au bout d’un mois.', 'Eu mudaria de ideia se, depois de um mês, os recém-contratados ainda estivessem com dificuldades.'),
          takeaway: 'Una condición concreta hace que la conclusión sea verificable y evita una generalización.',
        },
      ],
    },
    register: {
      title: t('Say it differently', 'Change de registre', 'Diga de outro jeito'),
      description: t('Keep the message. Change the tone four times.', 'Une intention, quatre tons différents.', 'Uma intenção, quatro tons diferentes.'),
      episodes: [
        register(t, 'idea', t('A risky idea', 'Une idée risquée', 'Uma ideia arriscada'),
          t('Explain that their plan won’t work.', 'Explique que leur projet ne marchera pas.', 'Explique que o plano não vai funcionar.'), [
            t('Honestly, I don’t see it working.', 'Franchement, je le sens mal.', 'Pra falar a verdade, acho que não vai rolar.'),
            t('I have concerns about the feasibility of this plan.', 'J’ai des réserves sur la faisabilité du projet.', 'Tenho ressalvas quanto à viabilidade do plano.'),
            t('I see the appeal. Could we explore another approach?', 'Je vois l’intérêt. On pourrait envisager une autre approche ?', 'Entendo a ideia. Será que podemos considerar outra abordagem?'),
            t('We can’t go ahead with this plan.', 'On ne peut pas donner suite à ce projet.', 'Não podemos seguir com esse plano.'),
          ]),
        register(t, 'deadline', t('An impossible deadline', 'Un délai impossible', 'Prazo impossível'),
          t('Decline a request to finish everything tonight.', 'Refuse de tout finir ce soir.', 'Recuse o pedido de terminar tudo hoje à noite.'), [
            t('No way I can get it all done tonight.', 'Ce soir, ça va pas le faire.', 'Hoje à noite não vai dar.'),
            t('I can deliver the full version tomorrow morning.', 'Je peux livrer la version complète demain matin.', 'Posso entregar a versão completa amanhã de manhã.'),
            t('Would a first draft tonight give you enough to work with?', 'Une première ébauche ce soir te permettrait d’avancer ?', 'Um rascunho hoje à noite já ajudaria?'),
            t('I won’t be able to finish tonight.', 'Je ne pourrai pas terminer ce soir.', 'Não vou conseguir terminar hoje à noite.'),
          ]),
      ],
    },
    mystery: {
      title: t('The mystery', 'L’enquête', 'O mistério'),
      description: t('Question witnesses and test a theory.', 'Interroge les témoins et vérifie ta théorie.', 'Interrogue testemunhas e teste sua hipótese.'),
      episodes: [
        {
          id: 'violin', title: t('The silent violin', 'Le violon silencieux', 'O violino silencioso'), mission: mystery,
          turns: [
            ['Emma', t('The violin disappeared during rehearsal. I was at the door until eight. What do you want to know?', 'Le violon a disparu pendant la répétition. J’étais à la porte jusqu’à huit heures. Tu voulais me demander quoi ?', 'O violino sumiu no ensaio. Fiquei na porta até as oito. O que quer saber?')],
            ['James', t('Emma saw nobody leave with a case. I heard the violin at eight fifteen. Ask me about the sound.', 'Emma n’a vu personne sortir avec un étui. À huit heures et quart, j’ai entendu le violon. Pose-moi une question sur le son.', 'A Emma não viu ninguém sair com um estojo. Ouvi o violino às oito e quinze. Me pergunte sobre o som.')],
            ['Emma', t('James says the same wrong note came back every twelve seconds. At eight ten I saw the empty case. What could explain that?', 'James dit que la même fausse note revenait toutes les douze secondes. À huit heures dix, j’ai vu l’étui vide. Comment l’expliquer ?', 'O James diz que a mesma nota errada se repetia a cada doze segundos. Às oito e dez vi o estojo vazio. Como explicar isso?')],
            ['Sophie', t('Before we accuse anyone, what could we check?', 'Avant d’accuser qui que ce soit, que pourrait-on vérifier ?', 'Antes de acusar alguém, o que podemos verificar?')],
          ],
          hint: 'Separá lo que alguien oyó de lo que dedujo. Una repetición exacta podría ser una pista.',
          example: t('James may have heard a recording. I’d check the rehearsal room speakers.', 'James a peut-être entendu un enregistrement. Je vérifierais les enceintes de la salle.', 'Talvez o James tenha ouvido uma gravação. Eu verificaria as caixas de som da sala.'),
          takeaway: 'Un bucle de audio explicaría la nota repetida. El estuche vacío por sí solo no prueba quién se llevó el violín.',
        },
        {
          id: 'cake', title: t('The missing cake', 'Le gâteau disparu', 'O bolo sumido'), mission: mystery,
          turns: [
            ['Sophie', t('The bakery says the cake arrived at our building. I never got it. What do you need to know?', 'La pâtisserie dit avoir livré le gâteau chez nous. Je ne l’ai pas reçu. Que veux-tu savoir ?', 'A confeitaria diz que entregou o bolo no prédio. Eu não recebi nada. O que quer saber?')],
            ['James', t('Sophie waited in the lobby of number sixteen. I delivered it to sixteen. Ask me what the entrance looked like.', 'Sophie attendait dans le hall du seize. J’ai bien livré au seize. Demande-moi de décrire l’entrée.', 'A Sophie esperou no saguão do número dezesseis. Entreguei no dezesseis. Me peça para descrever a entrada.')],
            ['Sophie', t('He remembers a red door and stairs. Our building has a glass door and a ramp. How can we both be right?', 'Il se souvient d’une porte rouge et d’un escalier. Ici, c’est une porte vitrée et une rampe. Comment peut-on avoir raison tous les deux ?', 'Ele lembra de uma porta vermelha e uma escada. Aqui tem uma porta de vidro e uma rampa. Como os dois podem ter razão?')],
            ['Emma', t('The receipt says “Garden”. What would you compare on the map?', 'Le reçu indique « Jardin ». Que comparerais-tu sur le plan ?', 'O recibo diz “Jardim”. O que você compararia no mapa?')],
          ],
          hint: 'Pedí la dirección completa. El número de puerta podría ser correcto en dos lugares.',
          example: t('Could the driver have confused Garden Street with Garden Avenue?', 'Le livreur aurait-il confondu la rue du Jardin et l’avenue du Jardin ?', 'Será que o entregador confundiu a Rua Jardim com a Avenida Jardim?'),
          takeaway: 'Dos calles con nombres parecidos son una hipótesis. Verificar el código postal sería una forma de probarla.',
        },
      ],
    },
    deal: {
      title: t('Make a deal', 'La négociation', 'Negociação'),
      description: t('Find the hidden priority and trade concessions.', 'Découvre la priorité cachée et négocie.', 'Descubra a prioridade oculta e negocie.'),
      episodes: [
        {
          id: 'venue', title: t('The perfect venue', 'La salle idéale', 'O espaço ideal'),
          mission: t('You have 400 for a party of 30. You can move the date, but everyone needs a seat.', 'Tu as 400 pour une fête de 30 personnes. La date est flexible, mais chacun doit avoir une place assise.', 'Você tem 400 para uma festa de 30 pessoas. A data é flexível, mas todos precisam de lugar para sentar.'),
          turns: [
            ['Alex', t('Saturday costs five hundred and fifty. What’s your offer?', 'Le samedi, c’est cinq cent cinquante. Que proposes-tu ?', 'No sábado custa quinhentos e cinquenta. Qual é sua proposta?')],
            ['Alex', t('I’m more concerned about empty evenings than the price. Can you be flexible?', 'Ce qui m’inquiète, ce sont les soirées sans réservation. Tu as de la marge ?', 'Minha preocupação são as noites sem reserva. Dá para flexibilizar?')],
            ['Alex', t('Thursday is three hundred and eighty with twenty-four chairs. Extra chairs are five each. What can you bring?', 'Jeudi, c’est trois cent quatre-vingts avec vingt-quatre chaises. Chaque chaise en plus coûte cinq. Que peux-tu apporter ?', 'Quinta fica trezentos e oitenta com vinte e quatro cadeiras. Cada cadeira extra custa cinco. O que você pode trazer?')],
            ['Alex', t('Let’s put that in writing. What are the final terms?', 'Mettons tout ça par écrit. On récapitule ?', 'Vamos colocar por escrito. Quais são as condições finais?')],
          ],
          hint: 'Preguntá qué necesita la otra parte. Calculá cuántas sillas extra podés alquilar sin pasarte.',
          example: t('If I bring six chairs, can we settle on 380 for Thursday?', 'Si j’apporte six chaises, on peut se mettre d’accord sur 380 pour jeudi ?', 'Se eu levar seis cadeiras, podemos fechar por 380 na quinta?'),
          takeaway: 'El salón quiere ocupar una noche libre. Alquilar seis sillas más te llevaría a 410. Podés traer al menos dos o negociar otro precio.',
        },
        {
          id: 'photo', title: t('A photo shoot', 'La séance photo', 'Ensaio fotográfico'),
          mission: t('You need ten photos by Friday. Your limit is 300. You can do your own editing.', 'Il te faut dix photos pour vendredi. Ton plafond est de 300. Tu peux faire les retouches.', 'Você precisa de dez fotos até sexta. Seu limite é 300. Você pode fazer a edição.'),
          turns: [
            ['Emma', t('My full package is four hundred and fifty for fifteen edited photos. What matters most to you?', 'Mon forfait est à quatre cent cinquante pour quinze photos retouchées. Quelle est ta priorité ?', 'Meu pacote completo custa quatrocentos e cinquenta por quinze fotos editadas. Qual é sua prioridade?')],
            ['Emma', t('Editing takes me longer than shooting. What could we cut?', 'Les retouches prennent plus de temps que la séance. Que pourrait-on enlever ?', 'Editar leva mais tempo do que fotografar. O que podemos cortar?')],
            ['Emma', t('I can send ten originals on Thursday for two hundred and ninety if you credit me. Any conditions?', 'Je peux envoyer dix originaux jeudi pour deux cent quatre-vingt-dix si tu me crédites. À quelles conditions ?', 'Posso enviar dez originais na quinta por duzentos e noventa com crédito para mim. Alguma condição?')],
            ['Emma', t('Can you confirm exactly what each of us is doing?', 'Tu peux confirmer qui fait quoi exactement ?', 'Pode confirmar exatamente o que cada um vai fazer?')],
          ],
          hint: 'Separá la toma de las fotos de la edición y acordá el permiso para modificarlas.',
          example: t('Provided I can edit the files myself, I’m happy to credit you.', 'À condition de pouvoir retoucher les fichiers, je veux bien te créditer.', 'Desde que eu possa editar os arquivos, faço questão de dar os créditos.'),
          takeaway: 'La edición le consume tiempo a Emma. Un acuerdo útil aclara cantidad, entrega, precio, crédito y derecho a editar.',
        },
      ],
    },
  };
}
