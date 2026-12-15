# Etapa 1 — Ferramentas de link: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** publicar no Cloudflare Workers um servidor MCP remoto, público e sem estado, com as ferramentas `create_diagram`, `read_diagram`, `list_diagram_types` e `get_syntax`, gerando links que abrem no DiagramTik.

**Arquitetura:** um Worker cujo `fetch` entrega `/mcp` ao `createMcpHandler` (SDK `agents`), que cria um `McpServer` novo a cada requisição. A lógica das ferramentas fica em funções puras (codec de link, catálogo de sintaxe, handlers), testadas com Vitest em Node. O Worker só faz o roteamento. Esta etapa não usa Durable Objects (eles entram na etapa 2, a sessão ao vivo).

**Stack:** TypeScript, Wrangler, `agents@0.36.2`, `@modelcontextprotocol/server@2.4.0` (versão exata exigida pelo `agents@0.36.2`), `zod@^4`, `pako@^2.2.0`, Vitest, npm.

**Spec:** `docs/superpowers/specs/2026-12-14-diagramtik-mcp-design.md` (seções 2, 5, 7.2, 8, 9 e 12, item 1).

## Restrições globais

- Custo zero: só recursos do plano grátis do Cloudflare Workers.
- Formato do link idêntico ao do DiagramTik: `#pako:<base64url(deflate(json))>`, deflate nível 9, sem `=` no final, `+`→`-`, `/`→`_`.
- JSON do estado, nesta ordem de chaves: `code`, `mermaid`, `grid`, `rough`, `panZoom`, `autoSync`, `updateDiagram`. Padrões: `grid: true`, `rough: false`, `panZoom: true`, `autoSync: true`, `updateDiagram: true`.
- Config padrão do Mermaid (texto exato, igual a `DEFAULT_MERMAID_CONFIG` do DiagramTik): `JSON.stringify({ theme: 'redux-color' }, null, 2)`.
- URL base: `https://diagramtik.vercel.app`; caminhos `/edit` e `/view`.
- Tamanho máximo do código Mermaid: 50 KB (51.200 bytes em UTF-8).
- `wrangler.jsonc`: `compatibility_flags: ["nodejs_compat"]` (obrigatório para `agents/mcp/server`).
- Código, nomes de ferramentas, descrições e README em inglês. Planos e specs em português.
- Commits: prefixo Conventional Commits, texto em português, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Autor: o usuário git já configurado (`junior_salzano`).
- Erros de ferramenta voltam como resultado com `isError: true` e mensagem clara. Nunca lançam exceção para o cliente.

## Foco da revisão

Casos que a spec não cita, mas que vão aparecer com uso real:

1. **Código com acentos e emoji** (`F[Antifraude ✅]`, `"Pagamento não autorizado"`): tem que ir e voltar pelo link sem corromper. Teste na Tarefa 1.
2. **Link colado "sujo"**: com espaços em volta, `/view` em vez de `/edit`, link do mermaid.live, ou com `?query` antes do `#`. Todos devem ser lidos. Teste na Tarefa 1.
3. **Código vazio ou só com espaços** em `create_diagram`: devolve erro, nunca um link de diagrama vazio. Teste na Tarefa 3.
4. **Tipo desconhecido em `get_syntax`** (`"flow"`, `"Sequence"`): maiúsculas e minúsculas não importam; tipo inexistente devolve erro que lista os tipos válidos. Teste nas Tarefas 2 e 3.
5. **`config` que não é JSON de objeto** (`"theme: dark"`, `"[]"`): devolve erro, porque o DiagramTik quebraria ao abrir. Teste na Tarefa 3.

---

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `package.json`, `tsconfig.json`, `wrangler.jsonc`, `vitest.config.ts`, `.gitignore` | projeto, build, deploy e testes |
| `src/diagram-link.ts` | codificar e decodificar o estado; montar e ler URLs do DiagramTik e do mermaid.live |
| `src/syntax/catalog.ts` | catálogo dos tipos de diagrama (id, nome, palavra-chave, exemplo, dicas) |
| `src/tools/handlers.ts` | handlers puros das 4 ferramentas (entrada validada → `ToolResult`) |
| `src/server.ts` | `createServer()`: cria o `McpServer` e registra as ferramentas com schema zod e descrições |
| `src/index.ts` | `fetch` do Worker: `/mcp`, `/health`, `/` |
| `test/*.test.ts` | testes Vitest (ambiente Node) |
| `README.md`, `LICENSE` | documentação pública e licença MIT |

---

### Tarefa 1: Projeto base + codec de link

**Arquivos:**
- Criar: `package.json`, `tsconfig.json`, `wrangler.jsonc`, `vitest.config.ts`, `.gitignore`
- Criar: `src/diagram-link.ts`
- Teste: `test/diagram-link.test.ts`

**Interfaces:**
- Produz:
  - `const DIAGRAMTIK_URL = "https://diagramtik.vercel.app"`
  - `const DEFAULT_MERMAID_CONFIG: string` (texto exato das restrições globais)
  - `const MAX_CODE_BYTES = 51_200`
  - `interface DiagramState { code: string; mermaid: string; [key: string]: unknown }`
  - `function createState(code: string, config?: string): DiagramState` (preenche os padrões na ordem de chaves das restrições)
  - `function encodeState(state: DiagramState): string` → `"pako:..."`
  - `function decodeState(value: string): DiagramState | null` (aceita com ou sem `#` antes)
  - `function buildDiagramUrls(state: DiagramState): { editUrl: string; viewUrl: string }`
  - `class DiagramLinkError extends Error`
  - `function parseDiagramUrl(input: string): DiagramState`: lança `DiagramLinkError` se o host não for `diagramtik.vercel.app`, `mermaid.live` ou `localhost`, ou se o hash não for um estado `pako:` válido

- [ ] **Passo 1: Criar o projeto base**

`package.json` com `"type": "module"` e scripts `dev: wrangler dev`, `deploy: wrangler deploy`, `test: vitest run`, `typecheck: tsc --noEmit`. Instalar:

```bash
npm i agents@0.36.2 @modelcontextprotocol/server@2.4.0 zod@^4 pako@^2.2.0
npm i -D wrangler typescript vitest @types/pako @cloudflare/workers-types
```

`wrangler.jsonc`: `name: "diagramtik-mcp"`, `main: "src/index.ts"`, `compatibility_date` igual à data do dia da implementação, `compatibility_flags: ["nodejs_compat"]`. `.gitignore`: `node_modules`, `.wrangler`, `.dev.vars`. `vitest.config.ts` com `environment: "node"` e `include: ["test/**/*.test.ts"]`.

- [ ] **Passo 2: Escrever os testes que falham**

Fixture real (link do card do portfólio, gerado pelo DiagramTik publicado):

```ts
const PORTFOLIO_LINK =
  "https://diagramtik.vercel.app/edit#pako:eNpVkGFrgzAQhv9KyKcW1v6AfRjIpGMgpbOyD9N-uJlTA5qTmKxz6n_fWVu6BRJ43-e9O3KDzEmhfBSyqOmcV2CdSMLMCD7B4TXlK17A4Rn6k9hsnsbAu4qs_sED9A0aN4rj-_PqKkSH9kvnuF4aMLnUkHef9D2KZBjaJdht4dZHTdOSTuasiNIIVYn29Nfcp3tyutA5OE2m-8d2aWCYWfAKr2AnNlseW0BdkR9FnMbobH-F8QKxK8nNNIze0hU_a-byQcgGbQNazSsZ5opMugobzNjIpMICfO0ymZlpDpf2knTWIytLvqxY8uBu1i2YD6LmHuBP07E3-d3xreLthhpKC7fg9Au7NYN3";
```

Testes:
- `decodes a real DiagramTik link`: `parseDiagramUrl(PORTFOLIO_LINK).code` começa com `"flowchart TD\n    API[API Gateway] -->|AuthorizePayment| SVC(Payment service)"` e `.mermaid === '{\n  "theme": "default"\n}'`.
- `re-encodes a real link to the same hash`: `encodeState(parseDiagramUrl(PORTFOLIO_LINK))` é igual ao trecho depois de `#` em `PORTFOLIO_LINK`. Isso prova compatibilidade byte a byte com o DiagramTik.
- `round-trips accents and emoji`: `decodeState(encodeState(createState('flowchart TD\n  A[Pagamento não autorizado ✅] --> B'))).code` é igual à entrada.
- `createState fills DiagramTik defaults in key order`: `Object.keys(createState("x"))` é igual a `["code","mermaid","grid","rough","panZoom","autoSync","updateDiagram"]` e `.mermaid === DEFAULT_MERMAID_CONFIG`.
- `buildDiagramUrls points to /edit and /view`: `editUrl` começa com `"https://diagramtik.vercel.app/edit#pako:"` e `viewUrl` com `"https://diagramtik.vercel.app/view#pako:"`, com o mesmo hash.
- `accepts /view, mermaid.live, query strings and surrounding spaces`: `parseDiagramUrl` aceita `"  " + PORTFOLIO_LINK.replace("/edit", "/view") + "\n"`, a mesma URL com host `mermaid.live` e com `?x=1` antes do `#`, e devolve o mesmo `code`.
- `rejects other hosts and invalid hashes`: `parseDiagramUrl("https://example.com/edit#pako:abc")` e `parseDiagramUrl("https://diagramtik.vercel.app/edit#pako:%%%")` lançam `DiagramLinkError`; `decodeState("pako:%%%")` devolve `null`.

- [ ] **Passo 3: Rodar e ver falhar**

Rodar: `npx vitest run test/diagram-link.test.ts`
Esperado: FALHA (módulo `src/diagram-link.ts` não existe).

- [ ] **Passo 4: Implementar `src/diagram-link.ts`**

Usar `deflate(..., { level: 9 })` e `inflate` do `pako` sobre `TextEncoder`/`TextDecoder`, e base64url manual (como em `diagramtik/src/lib/diagram-state.ts`). Em `decodeState`, devolver `null` se o JSON não for objeto ou `code` não for string; se `mermaid` não for string, usar `"{}"`, como o DiagramTik faz.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npx vitest run test/diagram-link.test.ts && npx tsc --noEmit`
Esperado: todos os testes PASSAM, sem erro de tipo.

- [ ] **Passo 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json wrangler.jsonc vitest.config.ts .gitignore src/diagram-link.ts test/diagram-link.test.ts
git commit -m "feat: cria o projeto e o codec de links compatível com o DiagramTik"
```

---

### Tarefa 2: Catálogo de sintaxe

**Arquivos:**
- Criar: `src/syntax/catalog.ts`
- Teste: `test/catalog.test.ts`

**Interfaces:**
- Produz:
  - `interface DiagramType { id: string; name: string; keyword: string; summary: string; example: string; tips: readonly string[] }`
  - `const DIAGRAM_TYPES: readonly DiagramType[]`
  - `function findDiagramType(id: string): DiagramType | undefined` (sem diferenciar maiúsculas, ignorando espaços em volta)

- [ ] **Passo 1: Escrever os testes que falham**

- `has the 22 DiagramTik types`: `DIAGRAM_TYPES.length === 22` e os `id`s são únicos.
- `every example starts with its keyword`: para cada tipo, `example.trimStart().startsWith(keyword)`.
- `core types have tips`: `flowchart`, `sequence`, `class`, `state`, `er` e `gantt` têm `tips.length >= 3`.
- `findDiagramType ignores case and spaces`: `findDiagramType(" Sequence ")?.keyword === "sequenceDiagram"`; `findDiagramType("flow") === undefined`.

- [ ] **Passo 2: Rodar e ver falhar**

Rodar: `npx vitest run test/catalog.test.ts`
Esperado: FALHA (módulo não existe).

- [ ] **Passo 3: Implementar `src/syntax/catalog.ts`**

Os 22 tipos e os exemplos vêm de `diagramtik/src/lib/sample-diagrams.ts` (Flowchart, Class, Sequence, Entity Relationship, State, Mindmap, Architecture, Block, C4, Gantt, Git, Kanban, Packet, Pie, Quadrant, Radar, Requirement, Sankey, Timeline, Treemap, User Journey, XY), copiados para cá. São os exemplos padrão do Mermaid, sem código privado. `id`s: `flowchart`, `class`, `sequence`, `er`, `state`, `mindmap`, `architecture`, `block`, `c4`, `gantt`, `git`, `kanban`, `packet`, `pie`, `quadrant`, `radar`, `requirement`, `sankey`, `timeline`, `treemap`, `journey`, `xy`. `keyword` é a primeira palavra do exemplo (ex.: `erDiagram`, `gitGraph`, `xychart-beta` ou a que o exemplo usar). `tips` são as regras que mais causam erro de sintaxe naquele tipo (ex.: em flowchart, texto com parênteses ou dois-pontos precisa de aspas: `A["Retry (3x)"]`).

- [ ] **Passo 4: Rodar e ver passar**

Rodar: `npx vitest run test/catalog.test.ts`
Esperado: PASSA.

- [ ] **Passo 5: Commit**

```bash
git add src/syntax/catalog.ts test/catalog.test.ts
git commit -m "feat: adiciona o catálogo de sintaxe dos tipos de diagrama"
```

---

### Tarefa 3: Handlers das ferramentas + servidor MCP

**Arquivos:**
- Criar: `src/tools/handlers.ts`, `src/server.ts`
- Teste: `test/handlers.test.ts`

**Interfaces:**
- Consome: `createState`, `buildDiagramUrls`, `parseDiagramUrl`, `DiagramLinkError`, `MAX_CODE_BYTES` (Tarefa 1); `DIAGRAM_TYPES`, `findDiagramType` (Tarefa 2).
- Produz:
  - `type ToolResult = { content: { type: "text"; text: string }[]; isError?: true }`
  - `function createDiagram(input: { code: string; config?: string }): ToolResult`
  - `function readDiagram(input: { url: string }): ToolResult`
  - `function listDiagramTypes(): ToolResult`
  - `function getSyntax(input: { type: string }): ToolResult`
  - `function createServer(): McpServer` (de `@modelcontextprotocol/server`), com nome `"diagramtik-mcp"` e versão igual à do `package.json`

- [ ] **Passo 1: Escrever os testes que falham**

- `createDiagram returns edit and view links`: o texto contém `editUrl` e `viewUrl` de `buildDiagramUrls(createState(code))`, sem `isError`.
- `createDiagram uses the given config`: com `config: '{"theme":"dark"}'`, `parseDiagramUrl` do link de edição devolve `mermaid === '{"theme":"dark"}'`.
- `createDiagram rejects empty code`: `code: "   \n"` → `isError: true`, e o texto menciona que o código está vazio.
- `createDiagram rejects code over 50 KB`: `"flowchart TD\n" + "A-->B\n".repeat(9000)` → `isError: true`, e o texto cita `50 KB`.
- `createDiagram rejects a config that is not a JSON object`: `"theme: dark"` e `"[]"` → `isError: true`.
- `readDiagram returns code and config`: com o link do portfólio, o texto contém o código Mermaid e a config.
- `readDiagram reports invalid links`: `"https://example.com"` → `isError: true`, e o texto diz que só aceita links do DiagramTik ou do mermaid.live.
- `listDiagramTypes lists all ids`: o texto contém os 22 `id`s.
- `getSyntax returns example and tips`: `type: "Sequence"` → texto contém o `example` e as `tips` de `sequence`.
- `getSyntax rejects unknown types listing valid ids`: `type: "flow"` → `isError: true`, e o texto contém `flowchart`.

- [ ] **Passo 2: Rodar e ver falhar**

Rodar: `npx vitest run test/handlers.test.ts`
Esperado: FALHA (módulo não existe).

- [ ] **Passo 3: Implementar `src/tools/handlers.ts`**

Saída em texto simples, legível para o agente. Exemplo para `createDiagram`: `"Edit: <editUrl>\nView: <viewUrl>"` + uma linha pedindo ao agente para mostrar o link de edição à pessoa. Validar `code.trim() !== ""`, tamanho em bytes (`TextEncoder`) e `config` com `JSON.parse` resultando em objeto não-array.

- [ ] **Passo 4: Implementar `src/server.ts`**

`createServer()` registra as 4 ferramentas com `server.registerTool(name, { description, inputSchema }, handler)`, delegando para os handlers. Schemas zod: `create_diagram { code: z.string(), config: z.string().optional() }`, `read_diagram { url: z.string() }`, `list_diagram_types {}`, `get_syntax { type: z.string() }`. Descrições (copiar exatamente):
- `create_diagram`: `"Create a Mermaid diagram and get a DiagramTik link to open and edit it. Show the edit link to the user. If unsure about syntax, call get_syntax first."`
- `read_diagram`: `"Read the Mermaid code and config from a DiagramTik or mermaid.live link, so you can change an existing diagram."`
- `list_diagram_types`: `"List the Mermaid diagram types DiagramTik supports, with their ids."`
- `get_syntax`: `"Get an example and the common pitfalls for one diagram type (use an id from list_diagram_types)."`

Sem teste próprio: o servidor é só cola, e é verificado pela Tarefa 4.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npx vitest run && npx tsc --noEmit`
Esperado: todos os testes PASSAM, sem erro de tipo.

- [ ] **Passo 6: Commit**

```bash
git add src/tools/handlers.ts src/server.ts test/handlers.test.ts
git commit -m "feat: adiciona as ferramentas MCP de criar e ler diagramas por link"
```

---

### Tarefa 4: Worker, verificação local, README e deploy

**Arquivos:**
- Criar: `src/index.ts`, `README.md`, `LICENSE`

**Interfaces:**
- Consome: `createServer()` (Tarefa 3).
- Produz: Worker publicado em `https://diagramtik-mcp.<subdomínio>.workers.dev`, com `/mcp` (MCP), `/health` (`200`, JSON `{"status":"ok"}`) e `/` (`200`, texto curto com o endpoint MCP e o link do repositório). Qualquer outro caminho: `404`.

- [ ] **Passo 1: Implementar `src/index.ts`**

`const mcpHandler = createMcpHandler(createServer, { route: "/mcp" })` no escopo do módulo. No `fetch`: `/mcp` → `mcpHandler(request, env, ctx)`; `/health` e `/` como descrito acima.

- [ ] **Passo 2: Verificar localmente com o MCP Inspector**

Rodar `npx wrangler dev` (porta 8787) e, em outro terminal:

```bash
curl -s localhost:8787/health
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --transport http --method tools/list
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --transport http --method tools/call --tool-name create_diagram --tool-arg 'code=flowchart TD
  A[Pedido] --> B[Pagamento]'
```

Esperado: `{"status":"ok"}`; as 4 ferramentas listadas; `create_diagram` devolve um link `https://diagramtik.vercel.app/edit#pako:...`. Abrir o link no navegador: o DiagramTik mostra os nós "Pedido" → "Pagamento".

- [ ] **Passo 3: Escrever `README.md` e `LICENSE`**

README em inglês: o que é (uma frase), endpoint público, como conectar (Claude Code: `claude mcp add --transport http diagramtik <url>/mcp`; Claude: conector personalizado com a URL; Cursor e VS Code: entrada `url` na config de MCP), tabela das ferramentas, como rodar local (`npm i`, `npm run dev`, `npm test`), stack e licença. Diagrama da arquitetura: um link do DiagramTik gerado pelo próprio `create_diagram`. `LICENSE`: MIT, `Copyright (c) 2026 Junior Salzano`.

- [ ] **Passo 4: Deploy (precisa do Junior)**

O Junior roda `npx wrangler login` uma vez no terminal dele. Depois: `npm test && npm run deploy`. Esperado: o Wrangler mostra a URL `https://diagramtik-mcp.<subdomínio>.workers.dev`. Atualizar o README com essa URL.

- [ ] **Passo 5: Verificar o serviço publicado**

Repetir os comandos do Passo 2 contra a URL publicada. Depois, num cliente real: `claude mcp add --transport http diagramtik <url>/mcp` e pedir ao Claude Code "crie um diagrama de sequência de um pagamento com antifraude". Esperado: o agente chama `get_syntax`/`create_diagram`, e o link abre o diagrama certo no DiagramTik.

- [ ] **Passo 6: Commit e push**

```bash
git add src/index.ts README.md LICENSE
git commit -m "feat: publica o servidor MCP no Cloudflare Workers"
git push
```

---

## Fora desta etapa

Sessão ao vivo (Durable Object + mudanças no DiagramTik), página `/mcp` no DiagramTik, limite de uso por IP e card no portfólio ficam nos planos das etapas 2, 3 e 4. Cada etapa terá seu próprio plano, escrito com o que esta etapa ensinar.
