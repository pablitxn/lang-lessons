import type { SituationId, FollowUpId } from './situation-choices';
import type { Scene } from './situation-scenes';

export const portuguesePhotoDescriptions: Record<SituationId, string> = {
  gare: 'Um trem e passageiros sob a cobertura de vidro de uma estação em Paris.',
  boulangerie: 'Croissants dourados em uma cesta na padaria.',
  hotel: 'Uma campainha no balcão da recepção de um hotel.',
  cafe: 'Cadeiras vermelhas nas mesas ao ar livre de um café em Paris.',
  telephone: 'Um telefone amarelo de disco.',
};

export const portugueseFollowUps: Record<FollowUpId, { line: string; hint: string; example: string; prompt: string }> = {
  deadline: {
    line: 'Só um momento. Esse trem faz várias paradas. Até que horas você precisa chegar?',
    hint: 'Explicá que necesitás llegar antes de las seis de la tarde.',
    example: 'Preciso chegar antes das seis da tarde.',
    prompt: 'Diga até que horas você precisa chegar.',
  },
  direct: {
    line: 'Com essa passagem você chega depois das seis. Prefere o trem direto?',
    hint: 'El más barato llega tarde. Aceptá el directo que te ofrecen.',
    example: 'Sim, prefiro o direto, por favor.',
    prompt: 'Confirme se quer a passagem do direto.',
  },
  quantity: {
    line: 'Um pão francês, certo. E quantos croissants você quer?',
    hint: 'Ya pediste el pan. Decí cuántos cruasanes querés.',
    example: 'Dois, por favor.',
    prompt: 'Diga quantos croissants você quer.',
  },
  bread: {
    line: 'Dois croissants. Vai querer um pão francês também?',
    hint: 'Ya pediste los dos cruasanes. Agregá un pan francés.',
    example: 'Sim, um pão francês também, por favor.',
    prompt: 'Inclua o pão no pedido.',
  },
  price: {
    line: 'Antes da troca, quer saber se tem alguma diferença no valor da diária?',
    hint: 'Preguntá si la habitación más grande cuesta lo mismo.',
    example: 'O preço é o mesmo?',
    prompt: 'Pergunte se há algum custo extra.',
  },
  day: {
    line: 'Se quinta não der, que outro dia fica bom para você?',
    hint: 'Proponé el viernes después de las cinco de la tarde.',
    example: 'Pode ser na sexta depois das cinco?',
    prompt: 'Diga em que dia você pode vir.',
  },
};

const bread = (words: string) => /\b(pao|paozinho|paezinhos|paes|baguete)\b/.test(words);
const pastries = (words: string) => /\b2 (?:unidades? de )?(?:croissants?|croassants?|croassas?|croissas?)\b/.test(words)
  || /\b(?:croissants?|croassants?) (?:eu quero |sao )?2\b/.test(words);
const direct = /\b(diret[oa]|15 45|3 45|17 50|5 50|48|segund[oa]|mais (cedo|rapido)|sem (parada\w*|baldeacao)|chega antes|outro trem)\b/;
const later = /\b(16 30|4 30|18 15|6 15|42|primeir[oa]|mais barat[oa])\b/;
const day = (answers: readonly string[]) => answers[1] === 'sunday' ? 'domingo' : 'sábado';
const pastry = (answers: readonly string[]) => answers[1] === 'brioche' ? 'um brioche' : 'um croissant de chocolate';

export const portugueseScenes: Record<SituationId, Scene> = {
  gare: {
    title: 'Na estação', partner: 'A atendente', avatar: 'ada',
    mission: 'Compre uma passagem de trem. Você precisa chegar antes das seis da tarde e só tem cinquenta reais.',
    turns: [
      {
        line: 'Boa tarde! O trem das três está lotado. O das quatro e meia custa quarenta e dois reais. Quer reservar?',
        hint: 'Antes de reservar, preguntá a qué hora llega el tren.',
        prompt: 'Confira o horário de chegada antes de reservar.',
        choices: [{ id: 'arrival', example: 'Que horas esse trem chega?',
          match: words => /\b(chega\w*|chego|destino|viagem|trajeto)\b/.test(words)
            && /\b(hora\w*|quando|antes|tempo|18|6|tarde|quanto|cedo|demora|duracao)\b/.test(words)
            || /^(?:(?:boa tarde|oi) )?(?:a )?que horas?(?: por favor)?$/.test(words)
            || /\b(antes das? (18|6)|quanto tempo (leva|demora))\b/.test(words) }],
        clarify: words => /\b(sim|claro|pode ser|reserv\w*|quero|passagem|lugar|compr\w*|outro trem|16 30|4 30|42)\b/.test(words) ? 'deadline' : undefined,
      },
      {
        line: 'Chega às seis e quinze da tarde. O direto sai às três e quarenta e cinco e chega às cinco e cinquenta. Custa quarenta e oito reais. Qual você prefere?',
        hint: 'Elegí el directo. Es el que llega a tiempo y entra en tu presupuesto.',
        prompt: 'Escolha o trem que chega antes das seis da tarde.',
        choices: [{ id: 'direct', example: 'Vou pegar o direto, por favor.', match: words => direct.test(words) && !later.test(words) }],
        clarify: words => later.test(words) && !direct.test(words) ? 'direct' : undefined,
      },
      {
        line: 'Certo, uma passagem no direto. Você prefere janela ou corredor?',
        hint: 'Pedí un asiento junto a la ventana o al pasillo. También podés decir que te da igual.',
        prompt: 'Diga onde prefere se sentar ou se tanto faz.',
        choices: [
          { id: 'window', example: 'Na janela, por favor.', match: /\b(janela|vidro)\b/ },
          { id: 'aisle', example: 'Prefiro o corredor.', match: /\bcorredor\b/ },
          { id: 'either', example: 'Tanto faz, obrigado!', match: /\b(tanto faz|qualquer|sem preferencia|nao (tenho preferencia|importa)|indiferente)\b/ },
        ],
      },
    ],
    closing: answers => 'Aqui está sua passagem' + (answers[2] === 'aisle' ? ' no corredor.' : ' na janela.') + ' O trem sai às três e quarenta e cinco da plataforma seis. Boa viagem!',
    grammar: 'Em “Que horas o trem chega?”, o verbo concorda com “o trem”. Você também pode perguntar “A que horas chega o trem?”.',
    vocabulary: 'A passagem é o bilhete de viagem. No trem direto, você vai até o destino sem trocar de trem.',
    natural: '“Vou pegar o direto, por favor.” É um jeito comum de escolher a passagem no guichê.',
  },
  boulangerie: {
    title: 'Na padaria', partner: 'O padeiro', avatar: 'theo',
    mission: 'Peça um pão francês e dois croissants para o café da manhã. Se faltar algum, escolha uma alternativa.',
    turns: [
      {
        line: 'Bom dia! O pão francês acabou de sair do forno. O que vai levar?',
        hint: 'Pedí un pan francés y dos cruasanes. Podés empezar con «Eu queria».',
        prompt: 'Peça um pão francês e dois croissants.',
        choices: [{ id: 'order', example: 'Eu queria um pão francês e dois croissants, por favor.', match: words => bread(words) && pastries(words) }],
        clarify: words => bread(words) ? 'quantity' : pastries(words) ? 'bread' : undefined,
      },
      {
        line: 'Só tenho um croissant tradicional. Para completar, você prefere um de chocolate ou um brioche?',
        hint: 'Para reemplazar el que falta, elegí el de chocolate o un brioche.',
        prompt: 'Escolha uma das duas opções para completar o pedido.',
        choices: [
          { id: 'chocolate', example: 'Pode ser o de chocolate.', match: /\b(chocolate|choco)\b/ },
          { id: 'brioche', example: 'Vou levar o brioche, então.', match: /\b(brioche|brioches|briochi)\b/ },
        ],
      },
      {
        line: answers => 'Então é um pão francês, um croissant tradicional e ' + pastry(answers) + '. Deu dezoito reais. Vai pagar com cartão ou em dinheiro?',
        hint: 'Elegí si pagás con tarjeta o en efectivo.',
        prompt: 'Diga como vai pagar.',
        choices: [
          { id: 'card', example: 'No débito, por favor.', match: /\b(cartao|debito|credito|aproximacao)\b/ },
          { id: 'cash', example: 'Vou pagar em dinheiro.', match: /\b(dinheiro|especie|nota\w*|moedas?)\b/ },
        ],
      },
    ],
    closing: answers => (answers[2] === 'card' ? 'Pagamento aprovado!' : 'Aqui está o troco!') + ' Coloquei o pão, o croissant tradicional e ' + pastry(answers) + ' na sacola. Bom apetite!',
    grammar: '“Eu queria” usa o imperfeito de querer para fazer um pedido com delicadeza. “Eu gostaria de” também funciona.',
    vocabulary: 'Na padaria, o pão francês também pode ter nomes regionais. Para pagar, diga “no débito”, “no crédito” ou “em dinheiro”.',
    natural: '“Pode ser o de chocolate.” O artigo “o” retoma o croissant sem repetir o nome.',
  },
  hotel: {
    title: 'No hotel', partner: 'A recepcionista', avatar: 'maya',
    mission: 'Seu quarto é barulhento. Peça outro mais tranquilo, confira o preço e aceite a troca se não houver custo extra.',
    turns: [
      {
        line: 'Boa noite! Aqui é a recepção. Como posso ajudar?',
        hint: 'Explicá que hay mucho ruido y que te gustaría cambiar de habitación.',
        prompt: 'Explique o problema com o barulho ou peça um quarto mais silencioso.',
        choices: [{ id: 'noise', example: 'Tem muito barulho no meu quarto. Posso trocar?',
          match: /\b(barulh\w*|ruid\w*|silenc\w*|quiet\w*|tranquil\w*|nao (consigo|posso) dormir|troc\w* (de |o |meu )?quarto|mudar de quarto)\b/ }],
      },
      {
        line: 'Sinto muito. Temos um quarto maior nos fundos, longe da rua. Quer fazer a troca?',
        hint: 'Preguntá si la tarifa se mantiene o si hay un costo extra.',
        prompt: 'Antes de aceitar, pergunte se o preço muda.',
        choices: [{ id: 'price', example: 'Tem algum custo extra ou a diária é a mesma?',
          match: /\b(precos?|valor|tarifa|diaria|custa\w*|custos?|mais caro|pagar|diferenca|gratuito|de graca|acrescimo|taxa|adicional|quanto (fica|e))\b/ }],
        clarify: words => /\b(sim|otimo|perfeito|aceito|pode|quero|trocar|obrigad[oa])\b/.test(words) ? 'price' : undefined,
      },
      {
        line: 'O valor é o mesmo e não há taxa de troca. Posso levar a chave nova agora?',
        hint: 'Aceptá el cambio y confirmá que te puede traer la llave ahora.',
        prompt: 'Confirme que quer trocar de quarto agora.',
        choices: [{ id: 'accept', example: 'Sim, pode trazer a chave agora. Muito obrigada!',
          match: /\b(sim|claro|pode|aceito|combinado|perfeito|agora|por favor|quero|otimo|tudo bem|ta bom)\b/ }],
      },
    ],
    closing: 'Combinado! Vou levar a chave do quarto dos fundos e ajudar com as malas. Tenha uma boa noite!',
    grammar: '“Posso trocar de quarto?” combina poder e um infinitivo. Para fazer um pedido mais delicado, diga “Eu poderia trocar de quarto?”.',
    vocabulary: 'A diária é o valor de uma noite no hotel. Um quarto nos fundos fica longe da entrada principal.',
    natural: '“Tem algum custo extra?” é uma pergunta direta e educada para confirmar o valor.',
  },
  cafe: {
    title: 'Um café com uma amiga', partner: 'Lívia', avatar: 'iris',
    mission: 'Convide a Lívia para tomar um café. Combinem o dia e decidam onde vão se sentar.',
    turns: [
      {
        line: 'Oi! Quanto tempo! A gente podia combinar alguma coisa. O que você sugere?',
        hint: 'Invitá a Lívia a tomar un café con vos. Usá un tono informal.',
        prompt: 'Faça um convite para tomar um café.',
        choices: [{ id: 'invite', example: 'Que tal a gente tomar um café?',
          match: words => /\b(cafe|cafezinho|cafeteria|cappuccino|expresso|espresso)\b/.test(words)
            && /\b(que tal|vamos|bora|vamo|topa|quer|voce|gente|nos|podia\w*|podemos|tomar|beber|junt\w*|conv\w*|marcar)\b/.test(words) }],
      },
      {
        line: 'Adorei! Esta semana trabalho até tarde. Pode ser sábado ou domingo à tarde?',
        hint: 'Elegí el sábado o el domingo a la tarde.',
        prompt: 'Escolha um dos dois dias do fim de semana.',
        choices: [
          { id: 'saturday', example: 'Sábado à tarde está ótimo.', match: /\bsabado\b/ },
          { id: 'sunday', example: 'Prefiro domingo, pode ser?', match: /\bdomingo\b/ },
        ],
      },
      {
        line: answers => 'Então tá, ' + day(answers) + ' às quatro da tarde no Café das Artes. Quer uma mesa lá fora ou prefere ficar lá dentro?',
        hint: 'Decile si preferís una mesa afuera o adentro.',
        prompt: 'Diga se prefere ficar dentro ou fora do café.',
        choices: [
          { id: 'outside', example: 'Vamos sentar lá fora?', match: /\b(fora|varanda|terraco|extern\w*|ar livre|calcada)\b/ },
          { id: 'inside', example: 'Lá dentro é mais tranquilo.', match: /\b(dentro|salao|intern\w*|interior|ar condicionado)\b/ },
        ],
      },
    ],
    closing: answers => 'Fechado! ' + (answers[1] === 'sunday' ? 'Domingo' : 'Sábado') + ' às quatro. Vou guardar uma mesa ' + (answers[2] === 'outside' ? 'lá fora.' : 'lá dentro.') + ' Até mais!',
    grammar: '“A gente podia” é uma sugestão informal. Com “a gente”, use a mesma forma do verbo que usaria com “ela”.',
    vocabulary: '“Lá fora” indica a área externa do café. “Lá dentro” indica a parte interna.',
    natural: '“Que tal um café?” e “Bora tomar um café?” são convites entre amigos. “Fechado!” confirma o combinado.',
  },
  telephone: {
    title: 'Ao telefone', partner: 'O cabeleireiro', avatar: 'nico',
    mission: 'Remarque o corte de terça. Você só pode ir na sexta depois das cinco da tarde.',
    turns: [
      {
        line: 'Salão da Vila, boa tarde! Aqui é o Nico. Em que posso ajudar?',
        hint: 'Explicá que tenés un turno el martes y necesitás cambiarlo.',
        prompt: 'Peça para remarcar o seu horário.',
        choices: [{ id: 'reschedule', example: 'Oi, Nico. Preciso remarcar meu horário de terça.',
          match: /\b(remarc\w*|reagend\w*|mudar|troc\w*|adiar|outro horario|imprevisto|nao (posso|vou poder|consigo) (ir|comparecer|na terca|terca))\b/ }],
      },
      {
        line: 'Sem problema! Tenho um horário na quinta às duas da tarde. Serve para você?',
        hint: 'Rechazá el jueves. Preguntá si hay lugar el viernes después de las cinco.',
        prompt: 'Proponha a sexta-feira depois das cinco da tarde.',
        choices: [{ id: 'friday', example: 'Quinta não dá. Tem vaga na sexta depois das cinco?',
          match: words => {
            if (!/\bsexta\b/.test(words) || /\bnao (?:posso |consigo |da )?(?:na )?sexta\b/.test(words)) return false;
            const friday = words.split(/\bsexta(?: feira)?\b/).at(-1)!;
            return !/\b(de manha|pela manha|da manha|nao|antes|meio dia|[1-4]|[7-9]|1[0-6]|19|2[0-3])\b/.test(friday);
          } }],
        clarify: words => /\b(quinta|sim|14|2|outro dia|nao da|mais tarde)\b/.test(words) ? 'day' : undefined,
      },
      {
        line: 'Na sexta tenho cinco e meia ou seis e meia da tarde. Qual horário você quer?',
        hint: 'Confirmá uno de los dos horarios y agradecé.',
        prompt: 'Escolha um dos dois horários disponíveis.',
        choices: [
          { id: 'early', example: 'Pode ser às cinco e meia, por favor.', match: /\b((17|5) 30|primeir[oa]|mais cedo)\b/ },
          { id: 'late', example: 'Às seis e meia, obrigado.', match: /\b((18|6) 30|segund[oa]|mais tarde|ultim[oa])\b/ },
        ],
      },
    ],
    closing: answers => 'Pronto! Cancelei o horário de terça e marquei para sexta às ' + (answers[2] === 'early' ? 'cinco e meia' : 'seis e meia') + ' da tarde. Até lá!',
    grammar: 'Em “às cinco e meia”, “às” junta a preposição “a” ao artigo “as”. “Meia” se refere a meia hora.',
    vocabulary: 'Remarcar é mudar o dia ou a hora de um compromisso. Uma vaga é um horário livre.',
    natural: '“Quinta não dá. Tem vaga na sexta?” é uma forma comum de recusar um horário e propor outro.',
  },
};
