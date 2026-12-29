import type { Tipo } from '../cena/pecas';
import type { Final } from './motor';

const pt = {
  titulo: 'Xeque Brutal', sub: 'O xadrez de sempre. As mortes, não.',
  modo: 'Modo', robo: 'Contra o robô', dupla: 'Dois jogadores', nivel: 'Dificuldade', facil: 'Fácil', normal: 'Normal', dificil: 'Difícil',
  lado: 'Você joga de', brancas: 'Brancas', pretas: 'Pretas', sorteio: 'Sorteio', voce: 'Você', nomeRobo: 'Robô', jogador1: 'Jogador 1', jogador2: 'Jogador 2',
  corDe: 'Cor de', outraCor: 'Escolher outra cor', coresIguais: 'Essa cor é parecida demais com a do outro lado. Escolha outra.',
  opcoes: 'Opções', sangue: 'Sangue', cameraLuta: 'Câmera nas lutas', girar: 'Virar o tabuleiro a cada vez', rapido: 'Animações rápidas', menosMovimento: 'Menos tremor e clarões', graficos: 'Gráficos', auto: 'Automático', alto: 'Alto', leve: 'Leve', volume: 'Efeitos sonoros', musica: 'Música',
  jogar: 'Jogar', continuar: 'Continuar partida', ranking: 'Ranking', mortes: 'Como cada peça mata', fechar: 'Fechar',
  vez: 'Vez de', pensando: 'pensando', xeque: 'Xeque', carregando: 'Acordando as peças', erro: 'O jogo não carregou. Verifique a internet e recarregue a página.', recarregar: 'Recarregar',
  desfazer: 'Desfazer', virar: 'Virar', desistir: 'Desistir', menu: 'Menu', lances: 'Lances', semLances: 'As brancas começam. Toque em uma peça.',
  promove: 'O peão chegou. Ele vira o quê?', certeza: 'Desistir desta partida?', sim: 'Desistir', nao: 'Continuar jogando',
  venceu: (n: string) => `${n} venceu`, empatou: 'Empate', revanche: 'Revanche', resumo: (l: number, m: number) => `${l} ${l === 1 ? 'lance' : 'lances'}, ${m} ${m === 1 ? 'morte' : 'mortes'}`,
  entrar: 'Entrar no ranking', seuNome: 'Seu nome no ranking', enviar: 'Enviar', enviando: 'Enviando. O servidor pode levar até um minuto para acordar.', enviado: 'Sua vitória está no ranking.', falhou: 'Não deu para enviar. Tente de novo.',
  nomeRuim: 'Use de 1 a 20 letras ou números.', buscando: 'Buscando. O servidor pode levar até um minuto para acordar.', rankingErro: 'O ranking não respondeu. Tente de novo daqui a pouco.', rankingVazio: 'Ninguém venceu o robô ainda. Seja a primeira pessoa.',
  pontos: 'Pontos', vitorias: 'Vitórias', rapida: 'Mais rápida', maisMortal: 'Peças mais mortais', regraPontos: 'Vencer no fácil vale 1 ponto, no normal 3 e no difícil 10.',
  arraste: 'Arraste para girar, role ou aperte para aproximar.', codigo: 'Código no GitHub',
  pecas: { peao: 'Peão', torre: 'Torre', bispo: 'Bispo', cavalo: 'Cavalo', dama: 'Dama', rei: 'Rei' } as Record<Tipo, string>,
  golpes: { peao: 'Um soco. Só um.', torre: 'Pula e esmaga.', bispo: 'Corta ao meio.', cavalo: 'Dá um coice para fora do tabuleiro.', dama: 'Explode com magia da cor dela.', rei: 'Um pouco de cada, na ordem.' } as Record<Tipo, string>,
  motivos: { 'xeque-mate': 'Xeque-mate', afogamento: 'Rei afogado, sem lance possível', 'material insuficiente': 'Peças insuficientes para o mate', '50 lances': '50 lances sem captura nem peão', repetição: 'A mesma posição se repetiu três vezes', desistência: 'Por desistência' } as Record<Final['motivo'], string>,
};

const en: typeof pt = {
  titulo: 'Xeque Brutal', sub: 'The same old chess. Not the same old deaths.',
  modo: 'Mode', robo: 'Against the bot', dupla: 'Two players', nivel: 'Difficulty', facil: 'Easy', normal: 'Normal', dificil: 'Hard',
  lado: 'You play as', brancas: 'White', pretas: 'Black', sorteio: 'Random', voce: 'You', nomeRobo: 'Bot', jogador1: 'Player 1', jogador2: 'Player 2',
  corDe: 'Color for', outraCor: 'Pick another color', coresIguais: 'That color is too close to the other side. Pick another one.',
  opcoes: 'Options', sangue: 'Blood', cameraLuta: 'Fight camera', girar: 'Turn the board every move', rapido: 'Fast animations', menosMovimento: 'Less shaking and flashing', graficos: 'Graphics', auto: 'Automatic', alto: 'High', leve: 'Light', volume: 'Sound effects', musica: 'Music',
  jogar: 'Play', continuar: 'Resume game', ranking: 'Ranking', mortes: 'How each piece kills', fechar: 'Close',
  vez: 'Turn:', pensando: 'thinking', xeque: 'Check', carregando: 'Waking the pieces up', erro: "The game didn't load. Check your connection and reload the page.", recarregar: 'Reload',
  desfazer: 'Undo', virar: 'Flip', desistir: 'Resign', menu: 'Menu', lances: 'Moves', semLances: 'White starts. Tap a piece.',
  promove: 'The pawn made it. What does it become?', certeza: 'Resign this game?', sim: 'Resign', nao: 'Keep playing',
  venceu: n => `${n} won`, empatou: 'Draw', revanche: 'Rematch', resumo: (l, m) => `${l} ${l === 1 ? 'move' : 'moves'}, ${m} ${m === 1 ? 'kill' : 'kills'}`,
  entrar: 'Join the ranking', seuNome: 'Your name on the ranking', enviar: 'Send', enviando: 'Sending. The server may take up to a minute to wake up.', enviado: 'Your win is on the ranking.', falhou: "It couldn't be sent. Try again.",
  nomeRuim: 'Use 1 to 20 letters or numbers.', buscando: 'Loading. The server may take up to a minute to wake up.', rankingErro: "The ranking didn't answer. Try again in a moment.", rankingVazio: 'Nobody has beaten the bot yet. Be the first.',
  pontos: 'Points', vitorias: 'Wins', rapida: 'Fastest', maisMortal: 'Deadliest pieces', regraPontos: 'Winning on easy is worth 1 point, normal 3 and hard 10.',
  arraste: 'Drag to turn, scroll or pinch to zoom.', codigo: 'Code on GitHub',
  pecas: { peao: 'Pawn', torre: 'Rook', bispo: 'Bishop', cavalo: 'Knight', dama: 'Queen', rei: 'King' },
  golpes: { peao: 'One punch. Just one.', torre: 'Jumps and crushes.', bispo: 'Cuts in half.', cavalo: 'Kicks it off the board.', dama: 'Blows it up with magic in her color.', rei: 'A bit of everyone, in order.' },
  motivos: { 'xeque-mate': 'Checkmate', afogamento: 'Stalemate', 'material insuficiente': 'Not enough pieces to mate', '50 lances': '50 moves without a capture or pawn move', repetição: 'The same position happened three times', desistência: 'By resignation' },
};

const pedido = new URLSearchParams(location.search).get('l') ?? navigator.language;
export const ingles = !pedido.toLowerCase().startsWith('pt');
export const T = ingles ? en : pt;
/** A notação sai do motor em português; em inglês, trocam-se as letras das peças. */
export const notacao = (n: string) => (ingles ? n.replace(/[CBTDR]/g, l => ({ C: 'N', B: 'B', T: 'R', D: 'Q', R: 'K' })[l]!) : n);
document.documentElement.lang = ingles ? 'en' : 'pt-BR';
