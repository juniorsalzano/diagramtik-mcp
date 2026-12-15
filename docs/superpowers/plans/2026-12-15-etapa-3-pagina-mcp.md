# Etapa 3 — Página `/mcp` e README final: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** uma página pública `/mcp` no DiagramTik, em português e inglês, que explica como conectar um agente de IA ao servidor MCP, com o endereço e as instruções de cada cliente prontos para copiar. Junto: tirar o `?live=` da barra de endereço durante a sessão ao vivo e fechar o README do `diagramtik-mcp`.

**Arquitetura:** no DiagramTik, o conteúdo da página fica num módulo de dados tipado (`src/lib/mcp-connect-content.ts`), com as duas línguas na mesma forma e os trechos de configuração gerados a partir de uma única constante de endpoint. A página (`src/app/mcp/page.tsx`) é um Server Component que escolhe a língua por `?lang=en` e só usa componentes cliente onde há interação (copiar e abas de cliente). A correção do `?live=` muda apenas a origem do id da sessão no hook `useLiveSession`: a URL ou o `sessionStorage` da aba.

**Stack:** Next.js 15 (App Router), Tailwind v4 com os tokens de `globals.css`, Geist e Geist Mono, lucide-react e Vitest. Para a verificação visual, Playwright (skill webapp-testing).

**Spec:** `docs/superpowers/specs/2026-12-14-diagramtik-mcp-design.md` (seções 2.4, 4, 7.4 último item, 7.5, 8 README e 12, item 3).

## Restrições globais

- Código em inglês; plano em português; textos da página em PT e EN, exatamente como na seção "Textos" abaixo.
- Commits em Conventional Commits, texto em português, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, **autor = usuário git já configurado (`junior_salzano`)**. Nunca usar `--author`.
- Branches: `feat/mcp-connect-page` (DiagramTik, saindo da `master`) e `docs/final-readme` (`diagramtik-mcp`, saindo da `main`).
- Endpoint do MCP (única fonte): `https://diagramtik-mcp.diagramtik-mcp.workers.dev/mcp`.
- Identidade visual: tokens existentes de `src/app/globals.css` (`background`, `panel`, `panel-strong`, `card`, `foreground`, `muted-foreground`, `border`, `primary`, `brand-navy`, `brand-mint`), funcionando nos temas claro e escuro. Fonte Geist para o texto; Geist Mono só para comandos, JSON e nomes de ferramentas. A marca é o fluxograma de três nós cujas arestas desenham um ✓ (`src/components/brand/logo.tsx`).
- Língua: `/mcp` é português; `/mcp?lang=en` é inglês. O seletor PT/EN é um par de links (funciona sem JavaScript). O conteúdo em inglês fica dentro de um elemento com `lang="en"`.
- Qualidade mínima: responsivo até 360 px, foco visível no teclado, `prefers-reduced-motion` respeitado e contraste AA nos dois temas.
- Publicação (merge na `master` e push, que dispara o deploy na Vercel; push da `main` do MCP) **só com confirmação do Junior**.

## Direção visual (decidida com a skill frontend-design)

- **O elemento memorável** (o único com movimento): no topo, um diagrama em SVG desenhado à mão, com três nós como os do logo: "Seu agente", "DiagramTik MCP" e "Seu editor". As duas arestas se desenham uma vez ao carregar (`stroke-dashoffset`, cerca de 900 ms) e formam o ✓ do logo em `brand-mint`. Com `prefers-reduced-motion`, aparece já desenhado. Os rótulos dos nós seguem a língua da página.
- **Layout:** coluna única alinhada à esquerda, texto com largura máxima de cerca de 68 caracteres. No desktop, o topo tem duas colunas (texto e campo do endereço à esquerda, diagrama à direita); no celular, empilha com o diagrama embaixo do texto.

```
┌──────────────────────────────────────────────────────────────┐
│ [logo] DiagramTik                       PT · EN   Abrir editor│
├──────────────────────────────────────────────────────────────┤
│ Conecte seu agente de IA        │     ( Seu agente )          │
│ ao DiagramTik                   │            ╲                │
│ lede (2 linhas)                 │      ( DiagramTik MCP )     │
│ ┌ https://…workers.dev/mcp [Copiar] ┐   ╱ ✓                  │
│ Sem login. Streamable HTTP.     │  ( Seu editor )             │
├──────────────────────────────────────────────────────────────┤
│ Como conectar                                                 │
│ [Claude Code][Claude][Cursor][VS Code]   ← abas               │
│ passos numerados do cliente + bloco de código [Copiar]        │
├──────────────────────────────────────────────────────────────┤
│ O que pedir      (3 pedidos de exemplo, cada um com Copiar)   │
│ O que o agente consegue fazer   (por link / ao vivo)          │
│ Privacidade e limites           (lista curta)                 │
│ rodapé: código-fonte (MIT) · voltar ao editor                 │
└──────────────────────────────────────────────────────────────┘
```

- **Evitar:** grade de cards iguais, rótulos em CAIXA ALTA acima dos títulos, `→` no fim de links, numeração decorativa. Números só nos passos de cada cliente, que são uma sequência de verdade. Seções separadas por espaço e por um título; sem fundo em gradiente.

## Textos

As chaves são as mesmas nas duas línguas (o TypeScript garante isso via `type McpConnectContent`). `{endpoint}` é a constante do endpoint.

| chave | PT | EN |
|---|---|---|
| `meta.title` | `Conectar um agente de IA · DiagramTik` | `Connect an AI agent · DiagramTik` |
| `meta.description` | `Conecte Claude, Cursor ou VS Code ao DiagramTik pelo MCP e peça diagramas Mermaid que abrem prontos para editar.` | `Connect Claude, Cursor or VS Code to DiagramTik over MCP and ask for Mermaid diagrams that open ready to edit.` |
| `nav.openEditor` | `Abrir editor` | `Open editor` |
| `hero.title` | `Conecte seu agente de IA ao DiagramTik` | `Connect your AI agent to DiagramTik` |
| `hero.lede` | `Peça um diagrama ao seu agente e ele chega aqui, pronto para editar. No modo ao vivo, você vê o agente desenhar no seu editor e ele lê o que você muda.` | `Ask your agent for a diagram and it lands here, ready to edit. In live mode you watch the agent draw in your editor, and it reads your changes.` |
| `hero.endpointLabel` | `Endereço do servidor MCP` | `MCP server address` |
| `hero.endpointNote` | `Sem login. Funciona em qualquer cliente MCP que aceite servidores remotos (Streamable HTTP).` | `No sign-in. Works with any MCP client that supports remote servers (Streamable HTTP).` |
| `diagram.agent` / `diagram.server` / `diagram.editor` | `Seu agente` / `DiagramTik MCP` / `Seu editor` | `Your agent` / `DiagramTik MCP` / `Your editor` |
| `copy.idle` / `copy.done` | `Copiar` / `Copiado` | `Copy` / `Copied` |
| `connect.title` | `Como conectar` | `How to connect` |
| Claude Code, passos | `Rode no terminal:` | `Run in your terminal:` |
| Claude, passos | `Abra Configurações e depois Conectores.` · `Escolha Adicionar conector personalizado.` · `Cole o endereço do servidor MCP e salve.` | `Open Settings, then Connectors.` · `Choose Add custom connector.` · `Paste the MCP server address and save.` |
| Cursor, passos | `Adicione ao arquivo .cursor/mcp.json:` | `Add to .cursor/mcp.json:` |
| VS Code, passos | `Adicione ao arquivo .vscode/mcp.json:` | `Add to .vscode/mcp.json:` |
| `prompts.title` | `O que pedir` | `What to ask` |
| `prompts.items` | `Desenhe um diagrama de sequência de um pagamento com antifraude.` · `Desenhe ao vivo o fluxo de pedidos com uma fila de reprocessamento.` · `Leia este link do DiagramTik e adicione uma etapa de aprovação.` | `Draw a sequence diagram of a payment with a fraud check.` · `Draw the order flow live, with a retry queue.` · `Read this DiagramTik link and add an approval step.` |
| `tools.title` | `O que o agente consegue fazer` | `What the agent can do` |
| `tools.byLink` (título + 4 itens) | `Por link` · `Criar um diagrama e devolver o link para editar (create_diagram).` · `Ler um link do DiagramTik ou do mermaid.live (read_diagram).` · `Listar os 22 tipos de diagrama (list_diagram_types).` · `Consultar a sintaxe de um tipo antes de desenhar (get_syntax).` | `By link` · `Create a diagram and return a link to edit it (create_diagram).` · `Read a DiagramTik or mermaid.live link (read_diagram).` · `List the 22 diagram types (list_diagram_types).` · `Look up a type's syntax before drawing (get_syntax).` |
| `tools.live` (título + 3 itens) | `Ao vivo` · `Abrir uma sessão e devolver o link que você abre aqui (start_live_session).` · `Trocar o diagrama no seu editor na hora (update_live_diagram).` · `Ler o diagrama atual, com as suas edições (read_live_diagram).` | `Live` · `Start a session and return the link you open here (start_live_session).` · `Replace the diagram in your editor instantly (update_live_diagram).` · `Read the current diagram, including your edits (read_live_diagram).` |
| `privacy.title` | `Privacidade e limites` | `Privacy and limits` |
| `privacy.items` | `Nos diagramas por link, o diagrama vai inteiro dentro do link; o servidor não guarda nada.` · `A sessão ao vivo expira depois de 2 horas sem atividade.` · `Quem tem o link da sessão ao vivo pode editar o diagrama. Envie só para quem você quiser.` · `Código aberto, licença MIT.` | `For link diagrams, the whole diagram travels inside the link; the server stores nothing.` · `A live session expires after 2 hours without activity.` · `Anyone with the live session link can edit the diagram. Share it only with people you choose.` · `Open source, MIT license.` |
| `footer.source` / `footer.editor` | `Código-fonte no GitHub` / `Voltar ao editor` | `Source code on GitHub` / `Back to the editor` |
| `header.connectAgent` (botão no editor) | `Conectar agente` | — (o editor só tem o rótulo em PT, como o selo ao vivo) |

URL do código-fonte: `https://github.com/juniorsalzano/diagramtik-mcp`.

## Foco da revisão

1. **Copiar quando a API de área de transferência não existe** (HTTP sem TLS, permissão negada): o botão não pode quebrar. Ele deve selecionar o texto do campo para a pessoa copiar à mão e manter o rótulo `Copiar`. Teste do helper na Task 2 e verificação na Task 3.
2. **Recarregar a página durante a sessão ao vivo** depois que o `?live=` saiu da URL: a aba continua na sessão. Abrir o mesmo endereço sem `?live=` **em outra aba** não entra na sessão. Teste na Task 1 e verificação na Task 3.
3. **`?lang=` com valor estranho** (`EN`, `es`, `en,pt`, vazio): `EN` vale inglês e qualquer outro valor cai em português, sem erro. Teste na Task 2.
4. **Trechos de JSON para Cursor e VS Code** precisam ser JSON válido, com o endpoint exato, porque a pessoa cola sem revisar. Teste na Task 2.
5. **Celular estreito (360 px)**: o endereço longo e os blocos de código não podem estourar a largura da página; o endereço quebra ou rola dentro do próprio campo. Verificação com screenshot na Task 3.

---

## Estrutura de arquivos

**`diagramtik`**

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/live-session.ts` | ganha `LIVE_SESSION_STORAGE_KEY`, `resolveLiveSessionId` e `removeLiveParam` (puros) |
| `src/hooks/use-live-session.ts` | id vindo da URL ou do `sessionStorage`; tira `?live=` da URL ao conectar; limpa o storage ao desconectar ou encerrar |
| `src/lib/mcp-connect-content.ts` | endpoint, conteúdo PT/EN, trechos por cliente, `resolveLanguage` |
| `src/lib/clipboard.ts` | `copyText(text): Promise<boolean>` |
| `src/app/mcp/page.tsx` | página (Server Component), `generateMetadata` por língua |
| `src/components/mcp/connection-diagram.tsx` | SVG do topo com a animação única |
| `src/components/mcp/copy-field.tsx` | campo somente leitura + botão Copiar (cliente) |
| `src/components/mcp/client-tabs.tsx` | abas acessíveis dos 4 clientes (cliente) |
| `src/components/layout/app-header.tsx` | link `Conectar agente` para `/mcp` |

**`diagramtik-mcp`**: `README.md`.

---

### Task 1: Tirar o `?live=` da barra de endereço

Repositório `~/projetos/diagramtik`, branch `feat/mcp-connect-page`.

**Arquivos:**
- Modificar: `src/lib/live-session.ts`, `src/lib/live-session.test.ts`, `src/hooks/use-live-session.ts`

**Interfaces:**
- Produz:
  - `const LIVE_SESSION_STORAGE_KEY = 'diagramtik-live-session'`
  - `function resolveLiveSessionId(search: string, storedId: string | null): string | null`: o id válido da URL tem prioridade; senão, o id guardado, se for válido; senão, `null`
  - `function removeLiveParam(url: { pathname: string; search: string; hash: string }): string`: devolve `pathname + search sem o parâmetro live + hash`; sem `?` sobrando quando a busca fica vazia

- [ ] **Passo 1: Criar a branch**

```bash
cd ~/projetos/diagramtik && git switch master && git pull --ff-only && git switch -c feat/mcp-connect-page
```

- [ ] **Passo 2: Escrever os testes que falham** (em `src/lib/live-session.test.ts`)

- `resolveLiveSessionId prefers the URL`: `("?live=" + A, B)` → `A`.
- `resolveLiveSessionId falls back to storage`: `("", B)` → `B`; `("?live=abc", B)` → `B`.
- `resolveLiveSessionId ignores invalid stored ids`: `("", "abc")` → `null`; `("", null)` → `null`.
- `removeLiveParam keeps other params and the hash`: `{ pathname: "/edit", search: "?live=" + A + "&x=1", hash: "#pako:abc" }` → `"/edit?x=1#pako:abc"`; `{ pathname: "/edit", search: "?live=" + A, hash: "#pako:abc" }` → `"/edit#pako:abc"`.

- [ ] **Passo 3: Rodar e ver falhar**

Rodar: `npx vitest run src/lib/live-session.test.ts`
Esperado: FALHA (as funções não existem).

- [ ] **Passo 4: Implementar os helpers e ajustar o hook**

No hook, ao montar: `const id = resolveLiveSessionId(location.search, sessionStorage.getItem(KEY))`. Com id: `sessionStorage.setItem(KEY, id)` e, se a URL tinha `live`, `history.replaceState(null, '', removeLiveParam(location))`. `disconnect()` e qualquer fim de sessão (`ended`, por qualquer motivo) fazem `sessionStorage.removeItem(KEY)`. `disconnect()` continua a remover `live` da URL, que já pode não estar lá. Acessos a `sessionStorage` ficam dentro de `try/catch`, porque alguns navegadores bloqueiam o storage; nesse caso o comportamento é o de hoje, só com a URL.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npx vitest run && npx tsc --noEmit && npm run lint`
Esperado: PASSA.

- [ ] **Passo 6: Commit**

```bash
git add src/lib/live-session.ts src/lib/live-session.test.ts src/hooks/use-live-session.ts
git commit -m "fix: tira o link da sessão ao vivo da barra de endereço"
```

---

### Task 2: Conteúdo da página `/mcp` (dados e helpers)

**Arquivos:**
- Criar: `src/lib/mcp-connect-content.ts`, `src/lib/mcp-connect-content.test.ts`, `src/lib/clipboard.ts`, `src/lib/clipboard.test.ts`

**Interfaces:**
- Produz:
  - `const MCP_ENDPOINT_URL = 'https://diagramtik-mcp.diagramtik-mcp.workers.dev/mcp'`
  - `const MCP_SOURCE_URL = 'https://github.com/juniorsalzano/diagramtik-mcp'`
  - `type Language = 'pt' | 'en'`
  - `function resolveLanguage(value: string | string[] | undefined): Language` (`"en"`, sem diferenciar maiúsculas → `'en'`; qualquer outro → `'pt'`)
  - `type ClientId = 'claude-code' | 'claude' | 'cursor' | 'vscode'`
  - `interface ClientGuide { id: ClientId; name: string; steps: readonly string[]; snippet?: { language: 'bash' | 'json'; code: string } }`
  - `interface McpConnectContent` com as chaves da seção "Textos" (`meta`, `nav`, `hero`, `diagram`, `copy`, `connect: { title; clients: readonly ClientGuide[] }`, `prompts`, `tools`, `privacy`, `footer`)
  - `const MCP_CONNECT_CONTENT: Record<Language, McpConnectContent>`
  - `async function copyText(text: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<boolean>` (o padrão é `navigator.clipboard`; devolve `false` se não existir ou se rejeitar, sem lançar erro)

- [ ] **Passo 1: Escrever os testes que falham**

`mcp-connect-content.test.ts`:
- `resolveLanguage`: `"en"`, `"EN"` e `["en"]` → `'en'`; `undefined`, `""`, `"es"`, `"en,pt"` e `"pt"` → `'pt'`.
- `clients are the same four, in order, in both languages`: os `id`s são `['claude-code','claude','cursor','vscode']` em PT e em EN.
- `json snippets are valid and use the endpoint`: em PT e em EN, o snippet do Cursor faz `JSON.parse` para `{ mcpServers: { diagramtik: { url: MCP_ENDPOINT_URL } } }`, e o do VS Code para `{ servers: { diagramtik: { type: 'http', url: MCP_ENDPOINT_URL } } }`.
- `claude code command`: o snippet é exatamente `` `claude mcp add --transport http diagramtik ${MCP_ENDPOINT_URL}` ``.
- `claude has steps and no snippet`: 3 passos e `snippet === undefined`.
- `copy is filled`: nenhuma string de `MCP_CONNECT_CONTENT.pt` ou `.en` está vazia (percorrer o objeto recursivamente).

`clipboard.test.ts`:
- `returns true when writeText resolves`, com um fake que registra o texto.
- `returns false when writeText rejects`.
- `returns false when there is no clipboard`: `copyText('x', undefined)` com `navigator.clipboard` ausente → `false`.

- [ ] **Passo 2: Rodar e ver falhar**

Rodar: `npx vitest run src/lib/mcp-connect-content.test.ts src/lib/clipboard.test.ts`
Esperado: FALHA (os módulos não existem).

- [ ] **Passo 3: Implementar os dois módulos**

Textos exatamente como na seção "Textos". Os snippets JSON são gerados com `JSON.stringify(obj, null, 2)` a partir de `MCP_ENDPOINT_URL`, e não escritos à mão.

- [ ] **Passo 4: Rodar e ver passar**

Rodar: `npx vitest run && npx tsc --noEmit && npm run lint`
Esperado: PASSA.

- [ ] **Passo 5: Commit**

```bash
git add src/lib/mcp-connect-content.ts src/lib/mcp-connect-content.test.ts src/lib/clipboard.ts src/lib/clipboard.test.ts
git commit -m "feat: adiciona o conteúdo em PT e EN da página de conexão do MCP"
```

---

### Task 3: Página `/mcp`, link no editor e verificação visual

**Arquivos:**
- Criar: `src/app/mcp/page.tsx`, `src/components/mcp/connection-diagram.tsx`, `src/components/mcp/copy-field.tsx`, `src/components/mcp/client-tabs.tsx`
- Modificar: `src/components/layout/app-header.tsx`

**Interfaces:**
- Consome: tudo da Task 2; `Logo` e `LogoMark` de `src/components/brand/logo.tsx`; `Button` de `src/components/ui/button.tsx`.
- Produz:
  - `export default async function McpPage({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> })`
  - `export async function generateMetadata({ searchParams })`: `title` e `description` vindos de `meta` da língua escolhida
  - `ConnectionDiagram({ labels: { agent; server; editor } })`
  - `CopyField({ value: string; label: string; copyLabel: string; copiedLabel: string; multiline?: boolean })`: usa `copyText`; com `true`, mostra `copiedLabel` por 2 s (`useTimedFlag`); com `false`, seleciona o texto do campo
  - `ClientTabs({ clients: readonly ClientGuide[]; copyLabel; copiedLabel })`: padrão WAI-ARIA de abas (`role="tablist"`, `tab`, `tabpanel`, setas esquerda/direita e Home/End movem o foco, `aria-selected`, `tabIndex` móvel)

- [ ] **Passo 1: Implementar a página e os componentes**

Seguir a seção "Direção visual". Cabeçalho da página: `Logo` (rótulo `DiagramTik`), o par de links `PT` e `EN` (`/mcp` e `/mcp?lang=en`, com `aria-current="page"` no ativo) e o link `nav.openEditor` para `/edit`. Os passos dos clientes são uma lista ordenada (`<ol>`); os pedidos de exemplo usam `CopyField` com `multiline`; as ferramentas vêm em duas listas, `Por link` e `Ao vivo`, com o nome da ferramenta em Geist Mono e `muted-foreground`. No caminho em inglês, o conteúdo fica em `<div lang="en">`. A animação do diagrama é só CSS (`@keyframes` com `stroke-dashoffset`), desligada em `@media (prefers-reduced-motion: reduce)`.

- [ ] **Passo 2: Link no editor**

Em `AppHeader`, antes do link do GitHub: um link para `/mcp` com o ícone `Bot` (lucide), `aria-label` e `title` `Conectar agente`, no mesmo estilo do link do GitHub.

- [ ] **Passo 3: Verificar no navegador (skill webapp-testing)**

`npm run dev`. Com Playwright, tirar screenshot e conferir:
1. `/mcp` em 1280 px, tema escuro e tema claro (`localStorage.theme = 'light'`): título, endereço, diagrama com o ✓ e as 4 abas.
2. `/mcp?lang=en`: textos em inglês, `PT` e `EN` alternam e o `lang="en"` está presente.
3. 360 px: nada estoura na horizontal (`document.documentElement.scrollWidth <= 360`).
4. Teclado: Tab chega ao botão Copiar com foco visível; nas abas, as setas trocam o cliente.
5. Copiar com permissão de clipboard concedida: o rótulo vira `Copiado` e a área de transferência tem o endpoint. Sem a API (`delete navigator.clipboard` via `addInitScript`): o texto do campo fica selecionado e nada quebra.
6. `reducedMotion: 'reduce'`: o diagrama aparece já completo no primeiro screenshot.
7. Editor `/edit`: o ícone `Conectar agente` leva a `/mcp`.
8. Task 1, com o Worker local (`npx wrangler dev --port 8789` em `diagramtik-mcp` e `.env.local` temporário com `NEXT_PUBLIC_LIVE_SERVER_URL=ws://localhost:8789`, apagado no fim): ao abrir `/edit?live=<id>`, a URL fica sem `live` e o selo mostra "Agente conectado"; depois de recarregar, continua conectado; numa aba nova com `/edit`, fica sem selo; depois de "Desconectar" e recarregar, fica sem selo.

Depois: `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`. Esperado: tudo PASSA. Parar todos os processos iniciados, pelo PID.

- [ ] **Passo 4: Commit**

```bash
git add src/app/mcp src/components/mcp src/components/layout/app-header.tsx
git commit -m "feat: cria a página de como conectar um agente ao DiagramTik"
```

---

### Task 4: README final do `diagramtik-mcp`

Repositório `~/projetos/diagramtik-mcp`, branch `docs/final-readme`.

**Arquivos:**
- Modificar: `README.md`

- [ ] **Passo 1: Criar a branch e atualizar o README**

`git switch main && git pull --ff-only && git switch -c docs/final-readme`. Mudanças:
- Logo abaixo do parágrafo de abertura, a frase `Setup for each client, in English and Portuguese: https://diagramtik.vercel.app/mcp?lang=en`.
- Diagrama da arquitetura novo, gerado pelo `create_diagram` **do servidor publicado**: um flowchart com o cliente MCP, o Worker com `/mcp` (sem estado), o Durable Object `LiveSession` (um por sessão, SQLite, alarme de 2 h) e o navegador com o DiagramTik ligado por WebSocket em `/sessions/:id/ws`. Trocar o link antigo pelo novo. Antes, conferir que o link abre o diagrama certo no DiagramTik.
- Revisar o texto inteiro contra o código atual: 7 ferramentas, limites (50 KB de código, 8 KB de config, 60 atualizações por minuto do agente), expiração "2 hours without activity", origens permitidas no WebSocket. Nada que exagere o que o projeto faz (spec, seção 4).

- [ ] **Passo 2: Commit**

```bash
git add README.md
git commit -m "docs: finaliza o README com a página de conexão e a arquitetura atual"
```

---

### Task 5: Publicar (confirmar com o Junior antes)

- [ ] **Passo 1:** conferir que os commits das duas branches têm autor `junior_salzano` (`git log --format='%an <%ae>'`).
- [ ] **Passo 2:** no DiagramTik, merge fast-forward da `feat/mcp-connect-page` na `master` e push, o que dispara a Vercel. Esperar o deploy e abrir `https://diagramtik.vercel.app/mcp` e `?lang=en`.
- [ ] **Passo 3:** no `diagramtik-mcp`, merge fast-forward da `docs/final-readme` na `main` e push. O README não precisa de deploy do Worker.
- [ ] **Passo 4:** verificar em produção: a página nas duas línguas e no celular; o botão Copiar; e uma sessão ao vivo pela URL pública, sem `?live=` na barra de endereço depois de conectar.

---

## Fora desta etapa

Vídeo e card no portfólio (etapa 4, que vai linkar `https://diagramtik.vercel.app/mcp` no card em PT e `https://diagramtik.vercel.app/mcp?lang=en` no card em EN). Também ficam fora: número de versão nas mensagens ao vivo, "Editor open" depois que o notebook dorme, limite por IP no `/mcp` e atualizar o Vitest do DiagramTik para a 4.
