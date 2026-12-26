import type { SituationId, FollowUpId } from '../../content/situation-choices';

type Line = string | ((answers: readonly string[]) => string);
export interface Choice {
  id: string;
  example: string;
  match: RegExp | ((words: string) => boolean);
}
export interface Turn {
  line: Line;
  hint: string;
  prompt: string;
  choices: readonly Choice[];
  clarify?: (words: string) => FollowUpId | undefined;
}
export interface Scene {
  title: string;
  partner: string;
  avatar: string;
  mission: string;
  turns: readonly [Turn, Turn, Turn];
  closing: Line;
  grammar: string;
  vocabulary: string;
  natural: string;
}

export const followUps: Record<FollowUpId, { line: string; hint: string; example: string; prompt: string }> = {
  deadline: {
    line: 'Un instant, ce train fait plusieurs arrêts. Vous devez être à Lyon pour quelle heure ?',
    hint: 'Explicá que necesitás llegar antes de las seis de la tarde.',
    example: 'Je dois être à Lyon avant 18 h.',
    prompt: 'Précise l’heure à laquelle tu dois être à Lyon.',
  },
  direct: {
    line: 'Avec ce billet, vous arriverez après 18 h. Le direct vous conviendrait-il mieux ?',
    hint: 'El tren más barato llega tarde. Aceptá el directo que te ofrecen.',
    example: 'Oui, le direct me convient mieux, merci.',
    prompt: 'Confirme que tu préfères le direct.',
  },
  quantity: {
    line: 'Et avec votre baguette, combien de croissants voulez-vous ?',
    hint: 'Ya pediste el pan. Ahora decile cuántos cruasanes querés.',
    example: 'Deux, s’il vous plaît.',
    prompt: 'Précise le nombre de croissants.',
  },
  bread: {
    line: 'Vous prenez aussi du pain ? Il me reste de belles baguettes.',
    hint: 'Ya pediste los dos cruasanes. Agregá una baguette.',
    example: 'Oui, une baguette, merci.',
    prompt: 'Pense à commander le pain aussi.',
  },
  price: {
    line: 'Avant de confirmer, vous avez une question sur le tarif ?',
    hint: 'Preguntá si la habitación más grande cuesta lo mismo.',
    example: 'C’est le même prix ?',
    prompt: 'Vérifie si tu dois payer plus cher.',
  },
  day: {
    line: 'Si jeudi ne vous convient pas, quel autre jour vous arrangerait ?',
    hint: 'Proponé el viernes después de las cinco de la tarde.',
    example: 'Vendredi après 17 h, si possible.',
    prompt: 'Indique le jour où tu es libre.',
  },
};

export const scenes: Record<SituationId, Scene> = {
  gare: {
    title: 'À la gare', partner: 'L’agente', avatar: 'ada',
    mission: 'Tu dois arriver à Lyon avant 18 h. Ton budget est de 50 €.',
    turns: [
      {
        line: 'Bonjour ! Le train de 15 h est complet. Celui de 16 h 30 coûte 42 €. Je vous réserve une place ?',
        hint: 'Antes de reservar, preguntá a qué hora llega a Lyon.',
        prompt: 'Vérifie l’heure d’arrivée avant de réserver.',
        choices: [{
          id: 'arrival', example: 'À quelle heure est-ce qu’il arrive à Lyon ?',
          match: words => /^(?:bonjour )?(?:a )?quelle heure(?: s il vous plait)?$/.test(words)
            || /\b(arriv\w*|attei\w*|a lyon|en gare|a destination|y sera\w*)\b/.test(words)
            && /\b(heure\w*|quand|avant|temps|18|tard|horaire\w*|combien|tot|a temps)\b/.test(words)
            || /\b(heure d arrivee|duree du (?:trajet|voyage)|temps (?:dure|prend) (?:le|ce) (?:trajet|voyage|train)|avant 18|pour 18|temps de trajet|heures a lyon)\b/.test(words),
        }],
        clarify: words => /\b(oui|accord|reserv\w*|prends|prendre|place|billet|plus tot|autre train|budget|16 30|42)\b/.test(words)
          ? 'deadline' : undefined,
      },
      {
        line: 'Il arrive à 18 h 15. Sinon, le train de 15 h 45 est direct. Arrivée à 17 h 50, pour 48 €. Lequel préférez-vous ?',
        hint: 'Elegí el directo. Es el único que llega a tiempo y entra en tu presupuesto.',
        prompt: 'Choisis le train qui arrive avant 18 h.',
        choices: [{
          id: 'direct', example: 'Je vais prendre le direct de 15 h 45, s’il vous plaît.',
          match: /\b(direct|15 45|17 50|48|deuxieme|second|le plus (tot|rapide)|le premier a arriver|celui qui arrive avant|celui la|sans correspondance|sans arret|autre train)\b/,
        }],
        clarify: words => /\b(16 30|18 15|42|le premier)\b/.test(words)
          ? 'direct' : undefined,
      },
      {
        line: 'Très bien, une place dans le direct. Vous préférez être côté fenêtre ou côté couloir ?',
        hint: 'Pedí un asiento junto a la ventana o al pasillo. También podés decir que te da igual.',
        prompt: 'Indique ta préférence pour la place.',
        choices: [
          { id: 'window', example: 'Côté fenêtre, s’il vous plaît.', match: /\b(fenetre|vitre|hublot)\b/ },
          { id: 'aisle', example: 'Je préfère le couloir, merci.', match: /\b(couloir|allee|passage)\b/ },
          { id: 'either', example: 'Peu importe, merci !', match: /\b(peu importe|comme vous voulez|egal|pas de preference|n importe|indifferent)\b/ },
        ],
      },
    ],
    closing: answers => 'Voici votre billet pour Lyon' + (answers[2] === 'aisle' ? ', côté couloir' : ', côté fenêtre') + '. Départ à 15 h 45, voie 6. Bon voyage !',
    grammar: '« À quelle heure arrive-t-il ? » Le t relie les deux voyelles dans la question inversée.',
    vocabulary: 'Un train direct te permet de voyager sans changer de train.',
    natural: '« Je vais prendre le direct, s’il vous plaît. » C’est une façon courante de faire ton choix au guichet.',
  },
  boulangerie: {
    title: 'À la boulangerie', partner: 'Le boulanger', avatar: 'theo',
    mission: 'Achète une baguette et deux croissants pour le petit-déjeuner. Si besoin, remplace l’un des croissants.',
    turns: [
      {
        line: 'Bonjour ! Qu’est-ce que je vous sers ce matin ?',
        hint: 'Saludá y pedí una baguette y dos cruasanes. Podés empezar con « Je voudrais… ».',
        prompt: 'Commande une baguette et deux croissants.',
        choices: [{ id: 'order', example: 'Bonjour, je voudrais une baguette et deux croissants, s’il vous plaît.',
          match: words => /\b(baguette|tradition)\b/.test(words) && /\b(2 (?:petits |bons )?croissants?|croissants? (?:au beurre )?(?:par |pour )?2)\b/.test(words) }],
        clarify: words => /\b(baguette|tradition)\b/.test(words) ? 'quantity'
          : /\b2 (?:petits |bons )?croissants?\b/.test(words) ? 'bread' : undefined,
      },
      {
        line: 'Il ne me reste qu’un croissant. Pour la deuxième viennoiserie, vous préférez un pain au chocolat ou une brioche ?',
        hint: 'Reemplazá el segundo cruasán por una de las dos alternativas.',
        prompt: 'Choisis de quoi remplacer le deuxième croissant.',
        choices: [
          { id: 'chocolate', example: 'Alors, un pain au chocolat à la place, merci.', match: /\b(chocolat|chocolatine|premier)\b/ },
          { id: 'brioche', example: 'Je prendrai une brioche, alors.', match: /\b(brioche|deuxieme|seconde)\b/ },
        ],
      },
      {
        line: answers => 'Une baguette, un croissant et ' + (answers[1] === 'brioche' ? 'une brioche' : 'un pain au chocolat') + '. Ça fait 4,80 €. Vous réglez comment ?',
        hint: 'Decí si vas a pagar con tarjeta o en efectivo.',
        prompt: 'Précise ton moyen de paiement.',
        choices: [
          { id: 'card', example: 'Par carte, s’il vous plaît.', match: /\b(carte|cb|sans contact|telephone|apple pay|google pay)\b/ },
          { id: 'cash', example: 'Je vais payer en espèces.', match: /\b(especes?|monnaie|liquide|billet|cash|pieces?)\b/ },
        ],
      },
    ],
    closing: answers => (answers[2] === 'cash' ? 'Merci, voici votre monnaie.' : 'Le paiement est passé, merci !') + ' Bonne journée et bon appétit !',
    grammar: '« Il ne me reste qu’un croissant » veut dire qu’il en reste seulement un. Ne… que exprime une restriction.',
    vocabulary: 'Les croissants, les brioches et les pains au chocolat sont des viennoiseries.',
    natural: '« Je prendrai une brioche, alors. » Le mot « alors » montre que tu adaptes ta commande.',
  },
  hotel: {
    title: 'À l’hôtel', partner: 'La réceptionniste', avatar: 'maya',
    mission: 'Ta chambre donne sur une rue bruyante. Trouve une chambre plus calme sans payer de supplément.',
    turns: [
      {
        line: 'Bonsoir ! Vous êtes dans la chambre 204, c’est bien ça ? Tout se passe bien ?',
        hint: 'Explicá que hay mucho ruido o pedí una habitación más tranquila.',
        prompt: 'Explique le problème de bruit à la réception.',
        choices: [{ id: 'noise', example: 'Il y a beaucoup de bruit dans ma chambre. Est-ce que je pourrais en changer ?',
          match: /\b(bruit\w*|bruyant\w*|sonore\w*|ronfl\w*|tapage|vacarme|dormir|sommeil|calme|tranquille|silencieu\w*|changer de chambre|autre chambre|donne sur la rue)\b/ }],
      },
      {
        line: 'Je suis désolée. Il nous reste une chambre plus grande qui donne sur la cour. Est-ce que ça vous irait ?',
        hint: 'Antes de aceptar, preguntá si cuesta más o si tiene el mismo precio.',
        prompt: 'Vérifie si le prix change.',
        choices: [{ id: 'price', example: 'Est-ce qu’il y a un supplément à payer ?',
          match: /\b(supplement\w*|prix|tarif|gratuit\w*|paie\w*|paye\w*|coute\w*|cout|combien|frais|surcout|cher\w*|en plus|extra)\b/ }],
        clarify: words => /\b(oui|bien|accord|parfait)\b/.test(words) ? 'price' : undefined,
      },
      {
        line: 'Le tarif reste le même. La chambre est prête. Voulez-vous faire le changement maintenant ?',
        hint: 'Aceptá el cambio y agradecé. Podés pedir la llave.',
        prompt: 'Confirme que tu veux changer de chambre.',
        choices: [{ id: 'accept', example: 'Oui, ça me va très bien. Merci beaucoup !',
          match: /\b(oui|accord|merci|ca me (va|convient)|parfait|volontiers|avec plaisir|je (la )?(veux|voudrais|prends|souhaite|confirme|vais prendre)|allons y|maintenant|accepte|clef?|changeons)\b/ }],
      },
    ],
    closing: 'Voilà la clé de la 312. Elle donne sur la cour, au calme. Passez une bonne nuit !',
    grammar: '« Est-ce que je pourrais… ? » Au conditionnel, le verbe pouvoir rend ta demande plus polie.',
    vocabulary: 'Une chambre qui donne sur la cour a des fenêtres du côté de la cour.',
    natural: '« Ça me va très bien, merci. » Une façon simple et chaleureuse d’accepter une proposition.',
  },
  cafe: {
    title: 'Un café entre amis', partner: 'Léa', avatar: 'iris',
    mission: 'Invite Léa à prendre un café. Mettez-vous d’accord sur un jour et un endroit où vous retrouver.',
    turns: [
      {
        line: 'Salut ! Ça fait longtemps qu’on ne s’est pas vus. Qu’est-ce que tu fais cette semaine ?',
        hint: 'Invitá a Léa a tomar un café. Como son amigos, tratala de « tu ».',
        prompt: 'Propose à Léa de prendre un café ensemble.',
        choices: [{ id: 'invite', example: 'Ça te dit de prendre un café ensemble ?',
          match: words => /\b(cafe|verre|boire quelque chose|cappuccino|expresso|espresso)\b/.test(words)
            && /\b(tu|te|toi|on|nous|peut|pourrait|allons|viens|ensemble|invite|prendre|boire|retrouv\w*|veux|partant\w*|ca (dit|tente)|dispo|libre)\b/.test(words) }],
      },
      {
        line: 'Avec plaisir ! Je travaille tous les soirs cette semaine. Samedi ou dimanche après-midi, ça t’irait ?',
        hint: 'Como no puede durante la semana, elegí el sábado o el domingo.',
        prompt: 'Choisis un des deux jours du week-end.',
        choices: [
          { id: 'saturday', example: 'Samedi après-midi, ça me va.', match: /\bsamedi\b/ },
          { id: 'sunday', example: 'Plutôt dimanche, si ça te va.', match: /\bdimanche\b/ },
        ],
      },
      {
        line: answers => 'Alors, ' + (answers[1] === 'sunday' ? 'dimanche' : 'samedi') + ' à 16 h au Café des Arts ? Ils ont une jolie terrasse. Tu préfères être dehors ou à l’intérieur ?',
        hint: 'Decile si preferís sentarte en la terraza o adentro.',
        prompt: 'Dis à Léa où tu aimerais t’installer.',
        choices: [
          { id: 'outside', example: 'On se retrouve en terrasse ?', match: /\b(dehors|terrasse|soleil|exterieur|plein air)\b/ },
          { id: 'inside', example: 'À l’intérieur, il fera plus chaud.', match: /\b(dedans|interieur|salle|au chaud|a l abri)\b/ },
        ],
      },
    ],
    closing: answers => 'Ça marche pour ' + (answers[1] === 'sunday' ? 'dimanche' : 'samedi') + ' à 16 h ! Je nous garde une table ' + (answers[2] === 'outside' ? 'sur la terrasse.' : 'à l’intérieur.') + ' À très vite !',
    grammar: 'Dans « On se retrouve ? », on signifie nous. Le verbe reste à la troisième personne du singulier.',
    vocabulary: 'Un verre peut désigner une boisson. « Prendre un verre » est aussi une invitation à se voir.',
    natural: '« Ça te dit de prendre un café ? » C’est une invitation familière entre amis.',
  },
  telephone: {
    title: 'Au téléphone', partner: 'Le coiffeur', avatar: 'nico',
    mission: 'Déplace ton rendez-vous de mardi chez le coiffeur. Tu es libre vendredi après 17 h.',
    turns: [
      {
        line: 'Salon Lumière, bonjour ! Je vous écoute.',
        hint: 'Explicá que no podés ir el martes y que querés cambiar el turno.',
        prompt: 'Demande à déplacer ton rendez-vous de mardi.',
        choices: [{ id: 'reschedule', example: 'Bonjour, j’aimerais décaler mon rendez-vous de mardi.',
          match: /\b(decal\w*|deplac\w*|chang\w*|report\w*|reprogramm\w*|repouss\w*|modifi\w*|annul\w*|autre (jour|date|creneau)|empechement|pas (?:venir |libre |disponible )?mardi|pas venir|plus venir|pas pouvoir venir)\b/ }],
      },
      {
        line: 'Bien sûr. J’ai une place jeudi à 14 h. Est-ce que vous êtes disponible ?',
        hint: 'Rechazá el jueves y proponé el viernes después de las cinco de la tarde.',
        prompt: 'Propose le vendredi en fin de journée.',
        choices: [{ id: 'friday', example: 'Jeudi, je ne peux pas. Vous auriez une place vendredi après 17 h ?',
          match: words => /\bvendredi\b/.test(words) && !/\b(matin|midi|avant 17|14|je ne peux pas vendredi|pas (?:libre |disponible )?vendredi)\b/.test(words.replace('apres midi', '')) }],
        clarify: words => /\b(jeudi|oui|14)\b/.test(words) ? 'day' : undefined,
      },
      {
        line: 'Vendredi, je peux vous proposer 17 h 30 ou 18 h 30. Quel créneau voulez-vous réserver ?',
        hint: 'Confirmá uno de los dos horarios y agradecé.',
        prompt: 'Confirme un horaire précis.',
        choices: [
          { id: 'early', example: 'Vendredi à 17 h 30, ce serait parfait.', match: /\b((17|5) 30|premier|plus tot)\b/ },
          { id: 'late', example: 'Je prends celui de 18 h 30, merci.', match: /\b((18|6) 30|deuxieme|second|plus tard|dernier)\b/ },
        ],
      },
    ],
    closing: answers => 'C’est noté pour vendredi à ' + (answers[2] === 'early' ? '17 h 30' : '18 h 30') + '. J’ai bien annulé le rendez-vous de mardi. À vendredi !',
    grammar: '« Vous auriez une place ? » Le conditionnel du verbe avoir permet de demander une disponibilité avec tact.',
    vocabulary: 'Un créneau est une plage horaire disponible pour un rendez-vous.',
    natural: '« J’ai un empêchement. » Cette phrase suffit pour expliquer que tu ne peux plus venir.',
  },
};
