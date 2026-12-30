import type { Copy, Episode, Role, Suite } from './types';

export const personalities: Record<Role, string> = {
  Emma: 'Outgoing and wry. Teases friends affectionately, but backs off when a boundary is set.',
  James: 'Playfully sceptical. Likes concrete counterexamples and dry humour.',
  Sophie: 'Warm, curious, sometimes indiscreet. Notices when someone goes quiet.',
  Alex: 'A perceptive interviewer. Listens closely, follows up on details and gently challenges assumptions.',
};

function interview(t: Copy, id: string, title: string, question: string, challenge: string, example: string): Episode {
  return {
    id, title,
    mission: t('You’re our guest. Take the conversation somewhere unexpected. You can turn a question back on the host.',
      'Le micro est à toi. Emmène la discussion ailleurs si tu veux. Tu peux aussi retourner une question à l’animateur.',
      'Hoje o microfone é seu. Leve a conversa para onde quiser. Você também pode devolver uma pergunta ao apresentador.'),
    turns: [
      ['Alex', question],
      ['Alex', t('Take me back to one moment that shaped that view. What did you notice first?', 'Raconte-moi un moment qui a façonné ton point de vue. Qu’as-tu remarqué en premier ?', 'Me leve até um momento que moldou essa opinião. O que você percebeu primeiro?')],
      ['Alex', challenge],
      ['Alex', t('What would someone who knows you well disagree with?', 'Sur quel point un proche ne serait-il pas d’accord avec toi ?', 'Em que ponto alguém que conhece você bem discordaria?')],
      ['Alex', t('Let’s leave our listeners with a question. What are you still unsure about?', 'Laissons une question en suspens. Qu’est-ce qui te fait encore hésiter ?', 'Vamos deixar uma pergunta para quem está ouvindo. Que dúvida você ainda tem?')],
    ],
    hint: 'Tomate un segundo para pensar en voz alta. Podés cuestionar la premisa de la pregunta o devolverla con un ejemplo.',
    example, takeaway: 'Buscá un momento en que hayas ajustado tu opinión, contado una anécdota o recogido una palabra del entrevistador. ¿Cómo podrías hilar mejor esas ideas?',
  };
}

export function immersion(t: Copy): Suite<2> {
  const dinner = t('Join in mid-conversation. Pick up someone’s joke and bring another person in.',
    'Prends la conversation en cours. Rebondis sur une blague et fais participer une autre personne.',
    'Entre no meio da conversa. Aproveite uma piada e inclua mais alguém no papo.');
  const subtext = t('Check what your friend means without assuming how they feel. The intention can change on replay.',
    'Vérifie ce que ton amie veut dire sans présumer de ses sentiments. Son intention peut changer à chaque partie.',
    'Descubra o que sua amiga quis dizer sem presumir como ela se sente. A intenção pode mudar a cada rodada.');
  return {
    dinner: {
      title: t('The dinner party', 'À table', 'Papo à mesa'),
      description: t('Three friends, a running joke and a seat for you.', 'Trois amis, une petite pique et une place pour toi.', 'Três amigos, uma provocação e um lugar para você.'),
      episodes: [
        {
          id: 'holidays', title: t('Separate holidays', 'Vacances en solo', 'Férias separadas'), mission: dinner,
          opening: [
            ['Emma', t('I think couples should go on separate holidays sometimes.', 'Je trouve qu’en couple, on devrait parfois partir en vacances chacun de son côté.', 'Acho que casais deveriam tirar férias separados de vez em quando.')],
            ['James', t('Absolutely. Especially if they want to stay together.', 'Bien sûr. Surtout s’ils veulent rester ensemble.', 'Com certeza. Principalmente se quiserem continuar juntos.')],
          ],
          turns: [
            ['Sophie', t('That’s so cynical! Tell me I’m not the only romantic here.', 'Quel cynisme ! Dis-moi que je ne suis pas la seule romantique ici.', 'Que cinismo! Me diz que não sou a única romântica aqui.')],
            ['Emma', t('For the record, James spent our last trip looking for Wi-Fi. Does that count as quality time?', 'Pour info, James a passé notre dernier séjour à chercher du Wi-Fi. C’est ça, profiter à deux ?', 'Só pra constar, o James passou a última viagem procurando Wi-Fi. Isso conta como tempo de qualidade?')],
            ['James', t('I was booking a surprise for Emma, actually. How would you have pulled that off?', 'En fait, je préparais une surprise pour Emma. Tu aurais fait comment, toi ?', 'Na verdade, eu estava reservando uma surpresa pra Emma. Como você teria feito?')],
            ['Sophie', t('Hang on. What if only one of you wants to go alone?', 'Attends. Et si un seul des deux a envie de partir en solo ?', 'Peraí. E se só um dos dois quiser viajar sozinho?')],
            ['Emma', t('Right then. Give us a toast that’ll keep the peace.', 'Allez, porte un toast pour qu’on se réconcilie.', 'Então faz um brinde pra selar a paz.')],
          ],
          hint: 'Retomá la broma sobre seguir juntos. Después preguntale a Sophie qué entiende por una escapada romántica.',
          example: t('I’m with Sophie on this one, although a little distance might save us from James’s Wi-Fi reviews.', 'Là, je suis du côté de Sophie, même si un peu de distance nous épargnerait les avis de James sur le Wi-Fi.', 'Nessa eu tô com a Sophie, mas um pouco de distância pouparia a gente das avaliações de Wi-Fi do James.'),
          takeaway: 'Ponerte de un lado con humor y recuperar una broma anterior crea complicidad sin dejar a nadie afuera.',
        },
        {
          id: 'goodbye', title: t('The disappearing act', 'Partir en douce', 'Saída de fininho'), mission: dinner,
          opening: [
            ['James', t('I’ll defend leaving a party without saying goodbye until my dying day.', 'Je défendrai toujours le droit de partir sans dire au revoir.', 'Vou defender até o fim o direito de sair de uma festa sem me despedir.')],
            ['Sophie', t('You mean until ten past nine, when you disappear?', 'Tu veux dire jusqu’à neuf heures dix, quand tu disparais ?', 'Até nove e dez, quando você some, né?')],
          ],
          turns: [
            ['Emma', t('What’s your rule? Do you owe the host a proper goodbye?', 'Et toi, tu fais comment ? On doit dire au revoir à la personne qui reçoit ?', 'E qual é a sua regra? Tem que se despedir de quem deu a festa?')],
            ['James', t('I seem to remember someone here leaving my birthday before the cake arrived…', 'Il me semble que quelqu’un ici est parti de mon anniversaire avant le gâteau…', 'Se não me engano, alguém aqui foi embora do meu aniversário antes do bolo…')],
            ['Sophie', t('He means you. I tried to cover for you. What should I have said?', 'Il parle de toi. J’ai essayé de te couvrir. J’aurais dû dire quoi ?', 'Ele tá falando de você. Tentei te dar uma cobertura. O que eu deveria ter dito?')],
            ['Emma', t('Go on then, give us your most outrageous excuse.', 'Allez, sors-nous ton excuse la plus invraisemblable.', 'Vai, inventa a desculpa mais absurda que conseguir.')],
            ['James', t('I’ll forgive you on one condition. You get to guess what it is.', 'Je te pardonne à une condition. À toi de deviner laquelle.', 'Eu te perdoo com uma condição. Adivinha qual é.')],
          ],
          hint: 'Hacete cargo con un poco de humor. Usá el detalle de la hora o el pastel para devolver la broma.',
          example: t('Guilty as charged. In my defence, I was just following your nine-ten rule.', 'Je plaide coupable. Pour ma défense, j’ai suivi ta règle des neuf heures dix.', 'Confesso. Em minha defesa, só segui a sua regra das nove e dez.'),
          takeaway: 'Usar una fórmula casi judicial en una charla entre amigos puede sonar cómico. Con alguien realmente dolido conviene reconocer primero el impacto.',
        },
      ],
    },
    podcast: {
      title: t('The podcast', 'Le podcast', 'No ar'),
      description: t('Be the guest in a long-form interview.', 'Prends le micro pour un entretien en profondeur.', 'Assuma o microfone em uma entrevista a fundo.'),
      episodes: [
        interview(t, 'love', t('Love & identity', 'Amour et identité', 'Amor e identidade'),
          t('Do we fall in love with a person or with how they make us feel?', 'Tombe-t-on amoureux d’une personne ou de ce qu’on ressent à ses côtés ?', 'A gente se apaixona por alguém ou pelo que sente ao lado dessa pessoa?'),
          t('If part of it is how we feel, does that make love selfish?', 'Si nos émotions comptent autant, est-ce que l’amour est égoïste ?', 'Se o que a gente sente pesa tanto, será que o amor é egoísta?'),
          t('I’m not sure I’d draw such a sharp line between the two.', 'Je ne ferais pas une distinction aussi nette entre les deux.', 'Não sei se eu separaria as duas coisas de forma tão rígida.')),
        interview(t, 'home', t('Travel & belonging', 'Ailleurs et chez soi', 'Viagens e raízes'),
          t('What makes a place feel like home when nobody knows your name?', 'Comment se sentir chez soi là où personne ne connaît ton nom ?', 'O que faz você se sentir em casa onde ninguém sabe seu nome?'),
          t('Can moving abroad make you feel like a stranger back home?', 'Vivre à l’étranger peut-il te faire sentir de passage dans ton propre pays ?', 'Morar fora pode fazer você se sentir uma visita no próprio país?'),
          t('It crept up on me the first time someone saved me a seat.', 'Je m’en suis rendu compte la première fois qu’on m’a gardé une place.', 'A ficha caiu na primeira vez que guardaram um lugar pra mim.')),
        interview(t, 'lie', t('A kind lie', 'Un mensonge bienveillant', 'Mentira por gentileza'),
          t('When did you last have to choose between honesty and kindness?', 'Quand as-tu dû choisir entre franchise et gentillesse pour la dernière fois ?', 'Quando foi a última vez que você teve que escolher entre sinceridade e gentileza?'),
          t('Who gets to decide which truths someone else can handle?', 'Qui décide quelles vérités une autre personne peut entendre ?', 'Quem decide quais verdades outra pessoa consegue ouvir?'),
          t('It depends on whose feelings I’m really trying to spare.', 'Ça dépend de qui je cherche vraiment à ménager.', 'Depende de quem eu estou realmente tentando poupar.')),
        interview(t, 'ending', t('Film & fiction', 'Cinéma et fiction', 'Cinema e ficção'),
          t('Tell me about a fictional character you’d never tolerate in real life.', 'Parle-moi d’un personnage de fiction que tu ne supporterais pas dans la vie.', 'Me fale de um personagem de ficção que você não suportaria na vida real.'),
          t('Does understanding a character ever turn into excusing them?', 'À force de comprendre un personnage, finit-on par l’excuser ?', 'Entender um personagem pode acabar virando uma desculpa para o que ele faz?'),
          t('I can see the appeal without wanting them at my dinner table.', 'Je comprends son charme sans avoir envie de l’inviter à dîner.', 'Entendo o encanto sem querer essa pessoa na minha mesa de jantar.')),
        interview(t, 'future', t('Technology & trust', 'Technologie et confiance', 'Tecnologia e confiança'),
          t('Which decision would you never let an algorithm make for you?', 'Quelle décision ne confierais-tu jamais à un algorithme ?', 'Que decisão você nunca deixaria um algoritmo tomar por você?'),
          t('Would you change your mind if it usually knew you better than your friends do?', 'Et s’il te connaissait mieux que tes amis, en général ?', 'E se na maioria das vezes ele conhecesse você melhor que seus amigos?'),
          t('Knowing my habits is a far cry from knowing what matters to me.', 'Connaître mes habitudes, c’est loin de savoir ce qui compte pour moi.', 'Conhecer meus hábitos é bem diferente de saber o que importa pra mim.')),
        interview(t, 'career', t('A different life', 'Une autre vie', 'Uma outra vida'),
          t('What ambition did you quietly outgrow?', 'Quelle ambition as-tu laissée derrière toi sans même t’en rendre compte ?', 'Que ambição você deixou de ter quase sem perceber?'),
          t('How do you tell the difference between letting go and giving up?', 'Comment distinguer le fait de lâcher prise de celui de renoncer ?', 'Como distinguir desapego de desistência?'),
          t('It stopped feeling like my idea of success.', 'Ça ne correspondait plus à ma vision de la réussite.', 'Aquilo deixou de combinar com a minha ideia de sucesso.')),
      ],
    },
    subtext: {
      title: t('Between the lines', 'Les sous-entendus', 'O que ficou no ar'),
      description: t('Hear the words. Check the intention.', 'Décèle une intention sans tirer de conclusions.', 'Perceba uma indireta sem tirar conclusões.'),
      episodes: [
        {
          id: 'cancel', title: t('Another cancellation', 'Encore une annulation', 'Outro cancelamento'), mission: subtext,
          turns: [
            ['Emma', t('Oh, don’t worry about cancelling again. I’m getting quite good at making plans on my own.', 'Ne t’en fais pas pour cette nouvelle annulation. Je commence à bien me débrouiller pour sortir toute seule.', 'Relaxa, não tem problema cancelar de novo. Já estou ficando boa em fazer planos sozinha.')],
            ['Emma', t('I’d actually told my sister we’d finally have an evening together.', 'J’avais dit à ma sœur qu’on allait enfin passer une soirée ensemble.', 'Eu tinha contado pra minha irmã que finalmente a gente ia ter uma noite só pra gente.')],
            ['Emma', t('I don’t want another promise. I’d like to know when I can count on you.', 'Je ne veux pas d’une autre promesse. J’aimerais savoir quand je peux compter sur toi.', 'Não quero outra promessa. Queria saber quando posso contar com você.')],
          ],
          intentions: [{
            turns: [
              ['Emma', t('I tried the cinema alone last week and honestly loved it.', 'Je suis allée au cinéma toute seule la semaine dernière et j’ai adoré.', 'Semana passada fui sozinha ao cinema e adorei de verdade.')],
              ['Emma', t('I’d still like to see you. Fancy breakfast tomorrow instead?', 'J’ai quand même envie de te voir. On prend le petit déj demain ?', 'Ainda quero te ver. Que tal um café da manhã amanhã?')],
            ],
            takeaway: 'Esta vez Emma disfrutó de salir sola. Preguntar antes de disculparte extensamente le da espacio para contártelo.',
          }],
          hint: 'Mencioná la repetición y comprobá tu interpretación con una pregunta abierta.',
          example: t('I may be reading too much into this, but did I let you down?', 'Je me fais peut-être des idées, mais est-ce que je t’ai déçue ?', 'Posso estar interpretando demais, mas te deixei na mão?'),
          takeaway: 'En esta versión Emma se sintió relegada. La pista fue su pedido de poder contar con vos. Una propuesta concreta vale más que una promesa imprecisa.',
        },
        {
          id: 'advice', title: t('A difficult day', 'Une journée difficile', 'Um dia difícil'), mission: subtext,
          turns: [
            ['Sophie', t('Another meeting where my idea became someone else’s. I just love teamwork.', 'Encore une réunion où mon idée est devenue celle de quelqu’un d’autre. J’adore le travail en équipe.', 'Mais uma reunião em que minha ideia virou a ideia de outra pessoa. Adoro trabalhar em equipe.')],
            ['Sophie', t('I know the steps. I’ve already spoken to my manager twice.', 'Je sais quoi faire. J’en ai déjà parlé deux fois à ma responsable.', 'Eu sei o que fazer. Já falei duas vezes com minha chefe.')],
            ['Sophie', t('Could we just sit here for a bit?', 'On pourrait rester là un instant ?', 'A gente pode só ficar aqui um pouquinho?')],
          ],
          intentions: [{
            turns: [
              ['Sophie', t('I have another meeting tomorrow. I can never get a word in.', 'J’ai une autre réunion demain. Je n’arrive jamais à en placer une.', 'Amanhã tenho outra reunião. Nunca consigo falar.')],
              ['Sophie', t('How would you bring it up without making a scene?', 'Comment tu aborderais le sujet sans faire de scène ?', 'Como você tocaria no assunto sem fazer uma cena?')],
            ],
            takeaway: 'Sophie buscaba una frase práctica para la próxima reunión. La pregunta final da pie a ensayarla juntas.',
          }],
          hint: 'Antes de dar un consejo, averiguá qué tipo de ayuda sería bienvenida.',
          example: t('Would it help to talk it through, or do you just need to vent?', 'Tu veux qu’on cherche une solution ou tu as juste besoin de vider ton sac ?', 'Quer pensar numa solução ou só precisa desabafar?'),
          takeaway: 'Acá la ironía abre un desahogo. La respuesta de Sophie indica que prefiere compañía a otro plan de acción.',
        },
      ],
    },
    twist: {
      title: t('Plot twist', 'Coup de théâtre', 'Reviravolta'),
      description: t('Improvise when the stakes suddenly change.', 'Improvise quand tout bascule.', 'Improvise quando tudo mudar de repente.'),
      episodes: [
        {
          id: 'date', title: t('The disastrous date', 'Le rendez-vous raté', 'O encontro desastroso'),
          mission: t('Make your friend laugh with a dating story. Invent as much as you like.', 'Fais rire ton amie avec une histoire de rendez-vous. Tu peux tout inventer.', 'Faça sua amiga rir com uma história de um encontro. Pode inventar à vontade.'),
          turns: [
            ['Emma', t('How bad was it? Start at the restaurant.', 'C’était si terrible que ça ? Raconte depuis le resto.', 'Foi tão ruim assim? Começa pelo restaurante.')],
            ['Emma', t('Wait, Sophie just walked in. She’s the one who set you two up.', 'Attends, Sophie vient d’arriver. C’est elle qui vous a présentés.', 'Espera, a Sophie acabou de chegar. Foi ela que apresentou vocês.')],
            ['Sophie', t('We’re still really close. I thought you two would hit it off. What happened?', 'On est toujours très proches. Je pensais que le courant passerait. Que s’est-il passé ?', 'A gente ainda é muito próximo. Achei que vocês iam se dar bem. O que aconteceu?')],
            ['Emma', t('You can’t leave us hanging. How did the evening end?', 'Tu ne vas pas nous laisser sur notre faim. Ça s’est terminé comment ?', 'Não deixa a gente na curiosidade. Como terminou a noite?')],
          ],
          hint: 'Reorientá la anécdota hacia algo que vos hiciste. Podés proteger a la otra persona y mantener el remate.',
          example: t('To be fair, I’m the one who spent ten minutes talking to the wrong table.', 'Pour être honnête, c’est moi qui ai parlé dix minutes à la mauvaise table.', 'Pra ser justa, fui eu que passei dez minutos falando com a mesa errada.'),
          takeaway: 'Un remate a costa propia puede salvar una historia incómoda cuando cambia la audiencia.',
        },
        {
          id: 'surprise', title: t('A birthday secret', 'Un secret d’anniversaire', 'Segredo de aniversário'),
          mission: t('Plan a surprise party with James. Keep the guest of honour in the dark.', 'Organise une fête surprise avec James sans éveiller les soupçons.', 'Planeje uma festa surpresa com o James sem levantar suspeitas.'),
          turns: [
            ['James', t('How do we get Emma to the rooftop at seven without her suspecting a thing?', 'Comment faire venir Emma sur la terrasse à sept heures sans qu’elle se doute de rien ?', 'Como levar a Emma pro terraço às sete sem ela desconfiar?')],
            ['Emma', t('I can hear you both. Am I on speaker?', 'Je vous entends tous les deux. Je suis sur haut-parleur ?', 'Estou ouvindo vocês dois. Estou no viva-voz?')],
            ['Emma', t('Then why did I get a calendar invitation called “Definitely not a party”?', 'Pourquoi j’ai reçu une invitation intitulée « Surtout pas une fête » ?', 'Então por que recebi um convite chamado “Com certeza não é uma festa”?')],
            ['James', t('She’s just told me she hates surprises. We have an hour. What do we change?', 'Elle vient de me dire qu’elle déteste les surprises. On a une heure. On change quoi ?', 'Ela acabou de dizer que odeia surpresas. Falta uma hora. O que a gente muda?')],
          ],
          hint: 'Reconocé lo que ya sabe, corregí el rumbo y ofrecé una alternativa que le permita elegir.',
          example: t('You caught us. Would you rather know the plan and pick the guests?', 'Tu nous as démasqués. Tu préfères connaître le programme et choisir les invités ?', 'Você pegou a gente. Prefere saber o plano e escolher quem vai?'),
          takeaway: 'Cuando cambia el objetivo, una transición explícita permite abandonar la excusa y darle a Emma el control.',
        },
      ],
    },
  };
}
