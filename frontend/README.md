# Site do VolatusTennis

Interface em React + TypeScript, compilada com o Vite para ficheiros estáticos. Lê os JSON que o pipeline
Python publica (`predicts/`, `analytics/`, `data/`) e não calcula nada do modelo.

## Trabalhar no site

```bash
npm ci
npm run dev                 # em desenvolvimento, com os dados publicados em volatustennis.me
npm run build               # compila para dist/
npm run ver -- 2026-10-20   # serve dist/ com um dia de teste (20 jogos); 2026-12-16 tem 1 jogo, 2026-11-24 nenhum
npm run verificar           # lint, tipos e testes unitários
npx playwright test         # testes no Chrome instalado (compilar antes); capturas em tests/capturas/
npm run peso                # falha se o JavaScript inicial passar de 100 KB comprimido
```

Os testes da troca de versão precisam do site antigo em `.antigo/`: `node scripts/referencia.mjs --casca`.

## Onde está cada coisa

| Pasta | O que tem |
|---|---|
| `src/tokens.ts` | Cores, letras, tamanhos e espaços. É o único sítio: o CSS e os gráficos leem daqui, e um teste impede valores soltos |
| `src/regras/` | Cálculos e textos, sem React: valor, ROI, stake, KPIs, banca, calibração, filtros |
| `src/paginas/` | Um separador por pasta. Só as Previsões vêm no JavaScript inicial |
| `src/componentes/`, `src/graficos/` | Peças partilhadas e os gráficos (Chart.js) |
| `src/pwa/`, `vite/sw.ts` | App instalável: service worker, avisos, botão de instalar e abertura |
| `tests/dados/`, `tests/esperado.json` | Dados reais congelados e os valores que o site antigo mostrava com eles |

## Regras

- **Os cálculos têm de dar o mesmo que o site antigo.** `tests/esperado.json` foi lido do site antigo a correr no
  Chrome (`npm run referencia`). Só se muda de propósito, quando a regra muda de propósito.
- **Não há versões para subir à mão.** O `sw.js` leva a lista dos ficheiros e uma versão calculada do conteúdo.
  Quem tem a página aberta vê "Há uma versão nova do site." e decide quando atualizar.
- O service worker fica em `/sw.js` e as caches chamam-se `volatus-shell-*` e `volatus-data`. Mudar estes nomes
  deixa versões antigas presas em quem já instalou a app.
- Os nomes dos estilos de jogo ficam em inglês, como no JSON.

## Publicação

O workflow diário (`.github/workflows/predictions.yml`) compila o site e publica-o com as previsões. Não há passo
manual: o que estiver na `main` sai na execução seguinte.

Se a compilação ou os testes falharem, saem só os dados e o site publicado fica como estava. O aviso aparece no
resumo da execução, em GitHub → Actions.

## Voltar atrás

**Um erro numa versão nova:** `git revert` do commit na `main`. A execução seguinte publica a versão corrigida.

**Voltar ao site anterior ao React:** `git revert` do PR que passou a compilar o site. `docs/` volta a ter o site antigo
e a execução seguinte publica-o.

**Sem esperar pela execução seguinte:** repor só a página no `gh-pages`, a partir da etiqueta `site-antes-react`. As
previsões e o histórico não são tocados. Não correr enquanto um workflow estiver a publicar.

```bash
git fetch origin gh-pages tag site-antes-react
git worktree add --detach ../volatus-repor origin/gh-pages
git -C ../volatus-repor checkout site-antes-react -- index.html sw.js site.webmanifest favicon.ico css js img fonts
git -C ../volatus-repor commit -m "Repõe o site anterior ao React"
git -C ../volatus-repor push origin HEAD:gh-pages
git worktree remove ../volatus-repor
```

Isto só dura até à execução seguinte, que volta a publicar o que está na `main`: fazer também o `git revert`.
Quem tem a app instalada também recua, porque o service worker antigo limpa as caches novas.
