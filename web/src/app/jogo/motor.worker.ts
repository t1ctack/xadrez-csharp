/// <reference lib="webworker" />
// Carrega o .NET dentro do worker e repassa os pedidos para a classe Ponte, em C#.

type Ponte = Record<string, (...args: (string | number | null)[]) => string>;
interface Dotnet { dotnet: { create(): Promise<{ getAssemblyExports(nome: string): Promise<{ Xeque: { Navegador: { Ponte: Ponte } } }> }> }; }

let ponte: Promise<Ponte> | undefined;

async function liga(base: string): Promise<Ponte> {
  const endereco = new URL('motor/_framework/dotnet.js', base).href;
  const { dotnet } = (await import(/* @vite-ignore */ endereco)) as Dotnet;
  const { getAssemblyExports } = await dotnet.create();
  return (await getAssemblyExports('Xeque.Navegador.dll')).Xeque.Navegador.Ponte;
}

addEventListener('message', async ({ data }: MessageEvent<{ id: number; metodo: string; args: (string | number | null)[]; base: string }>) => {
  try {
    const p = await (ponte ??= liga(data.base));
    postMessage({ id: data.id, ok: true, valor: p[data.metodo](...data.args) });
  } catch (e) {
    postMessage({ id: data.id, ok: false, valor: e instanceof Error ? e.message : String(e) });
  }
});
