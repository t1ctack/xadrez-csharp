// Abre o jogo publicado em um navegador e joga: clica nas casas, espera o robô responder e confere o histórico.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const raiz = new URL('../dist/', import.meta.url).pathname;
const servidor = createServer(async (req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/jogo/, '');
  try {
    const corpo = await readFile(join(raiz, caminho === '/' || caminho === '' ? 'index.html' : caminho));
    res.writeHead(200, { 'Content-Type': TIPOS[extname(caminho)] ?? (caminho === '/' ? 'text/html' : 'application/octet-stream') }).end(corpo);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const porta = servidor.address().port;

const navegador = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const erros = [];
try {
  const pagina = await navegador.newPage({ viewport: { width: 640, height: 480 }, locale: 'pt-BR' });
  pagina.on('pageerror', e => erros.push(String(e)));
  pagina.on('console', m => m.type() === 'error' && erros.push(m.text()));
  // Em uma subpasta, como no GitHub Pages.
  await pagina.goto(`http://127.0.0.1:${porta}/jogo/?teste`);
  await pagina.waitForSelector('xq-menu', { timeout: 60_000 });
  await pagina.evaluate(() => window.xeque.partida.muda({ modo: 'robo', nivel: 'dificil', lado: 'brancas', rapido: true, graficos: 'leve' }));
  await pagina.getByRole('button', { name: 'Jogar', exact: true }).click();
  const minhaVez = n => pagina.waitForFunction(n => { const p = window.xeque.partida; return !p.ocupada() && p.lances().length === n; }, n, { timeout: 120_000 });
  const toca = async casa => { const { x, y } = await pagina.evaluate(c => window.xeque.cena.naTela(c), casa); await pagina.mouse.click(x, y); };
  await minhaVez(0);
  await toca('e2');
  await toca('e4');
  await minhaVez(2);
  await toca('g1');
  await toca('f3');
  await minhaVez(4);
  const historico = await pagina.evaluate(() => window.xeque.partida.historico());
  if (historico[0] !== 'e4' || historico[2] !== 'Cf3') throw new Error('Histórico inesperado: ' + historico);
  if (erros.length) throw new Error(erros.join('\n'));
  console.log('Partida jogada:', historico.join(' '));
} catch (e) {
  console.error(erros.join('\n'));
  throw e;
} finally {
  await navegador.close();
  servidor.close();
}
