"""Compõe e sintetiza a trilha de batalha do jogo. Tudo é original e calculado aqui: nenhuma amostra gravada.

Uso: python3 ferramentas/musica.py      (precisa de numpy, scipy e ffmpeg)

Sai em três camadas com a mesma duração, que o jogo toca juntas e mistura conforme a partida esquenta:
  base    cordas em ostinato, baixo e um tambor discreto
  guerra  tambores de guerra, caixa, metal e pratos
  gloria  metais com a melodia, coro e cordas agudas
Cada arquivo tem 1 segundo a mais de cada lado, para o jogo emendar o laço sem estalo.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR, BPM, COMPASSOS = 44100, 138, 32
BATIDA = 60 / BPM
N = int(round(COMPASSOS * 4 * BATIDA * SR))
RNG = np.random.default_rng(7)
NOMES = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
def midi(n): return NOMES[n[:-1]] + 12 * (int(n[-1]) + 1)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def filtro(x, tipo, f, ordem=2): return sosfilt(butter(ordem, f, tipo, fs=SR, output='sos'), x)

ACORDES = {'Dm': ('D2', [0, 7, 12, 15]), 'Bb': ('A#1', [0, 7, 12, 16]), 'C': ('C2', [0, 7, 12, 16]), 'Gm': ('G1', [0, 7, 12, 15]), 'A': ('A1', [0, 7, 12, 16]), 'F': ('F1', [0, 7, 12, 16])}
A = 'Dm Dm Bb C Dm Bb Gm A'.split()
B = 'Dm F C Gm Bb F Gm A'.split()
HARMONIA = A + B + A + B
MEL_A = [('D4', 1.5), ('A3', .5), ('D4', 1), ('E4', 1), ('F4', 3), ('E4', .5), ('D4', .5), ('F4', 1.5), ('D4', .5), ('F4', 1), ('G4', 1), ('E4', 3), ('C4', 1),
         ('A4', 1.5), ('G4', .5), ('F4', 1), ('E4', 1), ('F4', 2), ('D4', 2), ('G4', 1.5), ('A4', .5), ('A#4', 1), ('G4', 1), ('A4', 3), ('C#4', 1)]
MEL_B = [('D5', 2), ('A4', 1), ('D5', 1), ('C5', 3), ('A4', 1), ('E5', 1.5), ('D5', .5), ('C5', 2), ('D5', 3), ('A#4', 1),
         ('F5', 1.5), ('E5', .5), ('D5', 1), ('A#4', 1), ('C5', 2), ('A4', 2), ('A#4', 1), ('A4', 1), ('G4', 1), ('A#4', 1), ('A4', 2), ('C#5', 2)]

class Faixa:
    """Soma em círculo: o rabo da última nota cai no começo, e o laço fecha perfeito."""
    def __init__(self): self.x = np.zeros((2, N))
    def poe(self, som, t, vol=1.0, pan=0.0):
        i = (int(round(t * SR)) + np.arange(som.shape[-1])) % N
        e, d = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        s = som if som.ndim == 2 else np.stack([som * e, som * d]) * 1.414
        np.add.at(self.x[0], i, s[0] * vol); np.add.at(self.x[1], i, s[1] * vol)

def eixo(dur): return np.arange(int(dur * SR)) / SR

def serra(f, t, brilho, formantes=None, vibrato=0.0):
    """Dente de serra por soma de harmônicos. `brilho` é o corte em Hz e pode variar no tempo."""
    fase = 2 * np.pi * f * t + vibrato * np.sin(2 * np.pi * 5.4 * t + RNG.random() * 6) * np.clip(t * 2.2, 0, 1) * 8 + RNG.random() * 6.28
    s = np.zeros_like(t)
    for h in range(1, max(2, int(min(9000, 16000) / f))):
        g = 1 / h / (1 + (h * f / brilho) ** 4)
        if formantes: g = g * sum(a * np.exp(-((h * f - c) / l) ** 2) for c, l, a in formantes)
        if np.max(g) < 2e-4 and h > 3: break
        s += g * np.sin(h * fase)
    return s

_cache = {}
def spiccato(m, forte):
    k = (m, forte, int(RNG.integers(3)))
    if k not in _cache:
        t = eixo(.34); s = np.zeros((2, len(t)))
        for i in range(6):
            v = serra(hz(m + RNG.normal(0, .07)), t, (2600 + 3800 * forte) * np.exp(-t * 6) + 700)
            p = (i / 5 - .5) * 1.3; s += np.stack([v * (1 - p * .7), v * (1 + p * .7)])
        s *= np.clip(t / .008, 0, 1) * np.exp(-t * (12 - 4 * forte))
        s += filtro(RNG.normal(0, 1, len(t)), 'bandpass', (1800, 5200)) * np.exp(-t * 90) * .5
        _cache[k] = s / 6
    return _cache[k]

def metais(m, dur, forca=1.0, vozes=5):
    t = eixo(dur + .35); env = np.clip(t / .055, 0, 1) * np.where(t < dur, 1, np.exp(-(t - dur) * 14)) * (.78 + .22 * np.exp(-t * 5) + .16 * np.clip(t / max(dur, .4), 0, 1))
    corte = 500 + forca * (4000 * np.clip(t / .09, 0, 1) * (.55 + .45 * np.exp(-t * 2.4)) + 500 * np.clip(t - .5, 0, 1.2))
    s = np.zeros((2, len(t)))
    for i in range(vozes):
        v = serra(hz(m + RNG.normal(0, .06)), t, corte, vibrato=.012); p = (i / max(1, vozes - 1) - .5) * 1.1
        d = int(RNG.uniform(0, .014) * SR); v = np.roll(v, d); v[:d] = 0
        s += np.stack([v * (1 - p * .6), v * (1 + p * .6)])
    return np.tanh(s * env / vozes * 1.7) / 1.3

AH = [(700, 160, 1.0), (1150, 190, .7), (2700, 330, .3), (300, 220, .5)]
def coro(m, dur):
    t = eixo(dur + 1.1); env = np.clip(t / .32, 0, 1) ** 1.3 * np.where(t < dur, 1, np.exp(-(t - dur) * 4.2))
    s = np.zeros((2, len(t)))
    for i in range(7):
        v = serra(hz(m + RNG.normal(0, .1)), t, 4200, AH, .02); p = (i / 6 - .5) * 1.5
        s += np.stack([v * (1 - p * .6), v * (1 + p * .6)])
    return s * env / 4

def cordas(m, dur):
    t = eixo(dur + .5); env = np.clip(t / .12, 0, 1) * np.where(t < dur, 1, np.exp(-(t - dur) * 8))
    s = np.zeros((2, len(t)))
    for i in range(6):
        v = serra(hz(m + RNG.normal(0, .08)), t, 3400, vibrato=.014); p = (i / 5 - .5) * 1.4
        s += np.stack([v * (1 - p * .6), v * (1 + p * .6)])
    return s * env / 6

def tambor(f0=52, dur=1.1, dureza=1.0):
    t = eixo(dur); s = np.zeros_like(t)
    for _ in range(3):   # três tocadores, nunca exatamente juntos
        d = RNG.uniform(0, .011); u = np.clip(t - d, 0, None); q = f0 * RNG.uniform(.97, 1.03)
        fase = 2 * np.pi * (q * u + q * 1.5 / 26 * (1 - np.exp(-u * 26)))
        s += (np.sin(fase) * np.exp(-u * 4.2) + .45 * np.sin(fase * 1.59) * np.exp(-u * 8) + .22 * np.sin(fase * 2.14) * np.exp(-u * 12)) * (u > 0)
        s += filtro(RNG.normal(0, 1, len(t)), 'bandpass', (180, 1900)) * np.exp(-u * 55) * dureza * .9 * (u > 0)
    return np.tanh(s * .62)

def caixa(dur=.22):
    t = eixo(dur); return (filtro(RNG.normal(0, 1, len(t)), 'bandpass', (900, 7500)) * np.exp(-t * 24) * .8 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 32) * .7)
def bigorna():
    t = eixo(.9); return sum(a * np.sin(2 * np.pi * f * t + a) * np.exp(-t * d) for f, a, d in [(1180, .5, 9), (1713, .6, 7), (2491, .5, 8), (3370, .35, 11), (4820, .25, 15), (6150, .15, 20)]) * np.clip(t / .001, 0, 1)
def prato(dur, cresce):
    t = eixo(dur); r = filtro(RNG.normal(0, 1, (2, len(t))), 'highpass', 3200 if not cresce else 2200)
    return r * ((t / dur) ** 3 if cresce else np.exp(-t * 2.3)) * .5

def sala(x, tempo, molhado, escuro=5200):
    """Reverberação de sala grande, em convolução circular."""
    t = eixo(tempo); ir = RNG.normal(0, 1, (2, len(t))) * np.exp(-t * 6.9 / tempo) * np.clip(t / .012, 0, 1)
    ir = filtro(filtro(ir, 'lowpass', escuro), 'highpass', 160); ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
    m = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(ir, N), N)
    return x + m * molhado

base, guerra, gloria = Faixa(), Faixa(), Faixa()
comp = 4 * BATIDA
OST = [0, 0, 1, 0, 2, 0, 1, 0, 0, 0, 1, 0, 3, 0, 2, 1]
ACENTO = {0, 3, 6, 8, 11, 14}
for c, ac in enumerate(HARMONIA):
    raiz, notas = ACORDES[ac]; r, t0, secao = midi(raiz), c * comp, c // 8
    if r < 34: r += 12
    for i, g in enumerate(OST):
        f = 1.0 if i in ACENTO else .35
        t = t0 + i * BATIDA / 4 + RNG.uniform(0, .005)
        base.poe(spiccato(r + notas[g], f), t, .58 if f == 1 else .3)
        base.poe(spiccato(r + 12 + notas[g], f), t, .42 if f == 1 else .2)
        if secao in (1, 3): gloria.poe(spiccato(r + 24 + notas[(g + 1) % 4], f), t, .2 if f == 1 else .1)
    for i in sorted(ACENTO):   # baixo: corda grave e um seno por baixo
        t = eixo(.42); b = (serra(hz(r - 12 if r >= 38 else r), t, 420) + .9 * np.sin(2 * np.pi * hz(r - 12 if r >= 38 else r) * t)) * np.exp(-t * 5.5) * np.clip(t / .006, 0, 1)
        base.poe(b, t0 + i * BATIDA / 4, .15)
    base.poe(tambor(46, 1.0, .35), t0, .26)
    # guerra
    for i, v in [(0, 1), (3, .72), (6, .8), (8, .9), (11, .7), (14, .8)]: guerra.poe(tambor(50 if i in (0, 8) else 66), t0 + i * BATIDA / 4, .56 * v, 0 if i in (0, 8) else (-.4 if i % 4 else .4))
    for i in range(16):
        if i not in ACENTO: guerra.poe(tambor(96, .35, .7), t0 + i * BATIDA / 4 + RNG.uniform(0, .006), RNG.uniform(.07, .14), RNG.uniform(-.7, .7))
    for b in (1, 3): guerra.poe(caixa(), t0 + b * BATIDA, .5, .1)
    if secao in (1, 3):
        for b in (1, 3): guerra.poe(bigorna(), t0 + b * BATIDA, .12, .35)
    if c % 8 == 7:   # virada
        for i in range(8): guerra.poe(tambor(110 - i * 8, .5), t0 + (2 + i / 4) * BATIDA, .28 + .035 * i, (i / 7 - .5) * 1.2); guerra.poe(caixa(.14), t0 + (2 + i / 4) * BATIDA, .12 + .03 * i)
        guerra.poe(prato(3 * BATIDA, True), t0 + BATIDA, .3)
    if c % 8 == 0: guerra.poe(prato(2.6, False), t0, .42)
    # coro e cordas longas
    for n in ([0, 3, 1] if secao in (0, 2) else [0, 1, 2, 3]):
        gloria.poe(coro(r + 12 + notas[n], comp * .96), t0, .06 if secao in (0, 2) else .085)
        if secao in (1, 3): gloria.poe(cordas(r + 24 + notas[n], comp * .98), t0, .07)
for secao, mel in enumerate([MEL_A, MEL_B, MEL_A, MEL_B]):
    t = secao * 8 * comp
    for nome, b in mel:
        m, d = midi(nome), b * BATIDA
        gloria.poe(metais(m, d * .93, 1.0 if secao % 2 else .8), t, .42)
        gloria.poe(metais(m - 12, d * .93, .7, 4), t, .27)
        if secao >= 2: gloria.poe(cordas(m + 12, d * .95), t, .1)
        t += d
    assert abs(t - (secao + 1) * 8 * comp) < 1e-6, 'a melodia não fecha os compassos'

pasta = Path(__file__).resolve().parent.parent / 'web/public/musica'
pasta.mkdir(parents=True, exist_ok=True)
prontas = {'base': sala(base.x, 1.7, .22), 'guerra': sala(guerra.x, 1.9, .26), 'gloria': sala(gloria.x, 2.6, .42)}
prontas = {k: filtro(np.concatenate([v, v], 1), 'highpass', 32)[:, N:] for k, v in prontas.items()}
pico = np.abs(sum(prontas.values())).max()
for nome, x in prontas.items():
    x = np.tanh(x / pico * 1.5) * .8
    y = np.concatenate([x[:, -SR:], x, x[:, :SR]], 1)
    print(nome, f'{N / SR:.4f}s', 'pico', round(float(np.abs(x).max()), 2), 'rms dB', round(20 * np.log10(np.sqrt((x ** 2).mean())), 1), 'graves/médios/agudos', [round(float(20 * np.log10(np.sqrt((filtro(x, 'bandpass', b) ** 2).mean()))), 1) for b in [(35, 200), (200, 2000), (2000, 10000)]])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-joint_stereo', '1', str(pasta / f'{nome}.mp3')], input=y.T.astype('<f4').tobytes(), check=True)
