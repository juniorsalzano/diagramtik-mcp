# Etapa 2 — Sessão ao vivo: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** o agente abre uma sessão ao vivo, a pessoa abre o link no DiagramTik e cada mudança do agente aparece na hora no editor. A pessoa também edita, e o agente lê essas edições.

**Arquitetura:** o Worker ganha um Durable Object `LiveSession` (um por sessão, com SQLite e WebSocket em modo de hibernação) e a rota `/sessions/:id/ws`. As três ferramentas novas continuam no MCP sem estado e falam com o Durable Object por RPC, passando por uma interface `LiveSessionGateway`. Assim os handlers seguem puros e testáveis em Node com um gateway falso. No DiagramTik (repositório privado), um hook `useLiveSession` lê `?live=`, conecta no WebSocket, aplica os snapshots do agente (salvando antes o estado anterior no histórico) e envia as edições da pessoa com debounce de 500 ms.

**Stack:** igual à etapa 1, mais `@cloudflare/vitest-pool-workers` (que exige `vitest@^4.1`) para testar o Durable Object no runtime do Workers. No DiagramTik: Next.js 15, zustand e Vitest (novo, só para a lógica pura).

**Spec:** `docs/superpowers/specs/2026-12-14-diagramtik-mcp-design.md` (seções 2.3, 5, 7.1, 7.2, 7.3, 7.4, 8, 9 e 12, item 2).

## Restrições globais

- Tudo o que vale na etapa 1 continua valendo: custo zero, código em inglês, plano em português, commits em Conventional Commits com texto em português e terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, erros de ferramenta como resultado `isError: true`.
- Branches: `feat/live-session` saindo da `main` no `diagramtik-mcp` e `feat/live-session` saindo da `master` no `diagramtik`.
- Durable Object **só na versão com SQLite**, porque é a única do plano grátis: migração `{ "tag": "v1", "new_sqlite_classes": ["LiveSession"] }`, binding `LIVE_SESSIONS`.
- `sessionId`: 16 bytes de `crypto.getRandomValues` (128 bits) em base64url, ou seja, 22 caracteres que casam com `/^[A-Za-z0-9_-]{22}$/`. Formato do link ao vivo: `https://diagramtik.vercel.app/edit?live=<sessionId>`.
- Expiração: 2 horas sem atividade (`SESSION_TTL_MS = 7_200_000`). Um alarme do Durable Object apaga os dados.
- Limites: código de até 50 KB (`MAX_CODE_BYTES`) e config de até 8 KB (`MAX_CONFIG_BYTES`), os dois já em `src/diagram-link.ts`. Mensagem do WebSocket com no máximo 64 KB (`MAX_SOCKET_MESSAGE_BYTES = 65_536`). Atualizações do agente: 60 por minuto por sessão (`MAX_AGENT_UPDATES_PER_MINUTE`). Edições do navegador: 120 por minuto por sessão (`MAX_BROWSER_EDITS_PER_MINUTE`), o máximo natural com debounce de 500 ms.
- Origens aceitas no WebSocket: `https://diagramtik.vercel.app`, além de `http://localhost:<qualquer porta>` e `http://127.0.0.1:<qualquer porta>`. Qualquer outra origem, ou nenhuma, recebe `403`.
- Conflito: vence a última escrita, sempre com o código inteiro, sem mesclar.
- O Mermaid do DiagramTik precisa rodar sempre com `securityLevel: 'strict'`, mesmo que a config diga outra coisa.
- Deploy do Worker e push para a `master` do DiagramTik (que dispara o deploy na Vercel) **precisam de confirmação do Junior**.

### Protocolo do WebSocket (decisão deste plano; a spec deixou o formato livre)

Mensagens JSON em texto.

| Direção | Mensagem | Quando |
|---|---|---|
| servidor → navegador | `{ "type": "snapshot", "code": string, "config": string, "source": "agent" \| "user" }` | logo ao conectar (estado atual); a cada `update` do agente; a cada edição vinda de **outra** aba |
| servidor → navegador | `{ "type": "error", "message": string }` | edição inválida, grande demais ou acima do limite. A sessão não muda. |
| servidor → navegador | `{ "type": "ended", "reason": "expired" \| "not_found" }`, seguida de `close(4404)` | sessão inexistente ao conectar, ou quando o alarme expira a sessão |
| navegador → servidor | `{ "type": "edit", "code": string, "config": string }` | edição da pessoa, com debounce de 500 ms |

## Foco da revisão

1. **Eco do snapshot do agente:** aplicar um snapshot do agente muda o store, e o hook não pode devolver esse mesmo código como edição da pessoa. Se devolver, `read_live_diagram` passa a dizer `lastEditBy: user` sem a pessoa ter tocado em nada. Teste de `shouldSendEdit` na Task 5.
2. **Pessoa digitando quando chega uma mudança do agente:** o estado anterior precisa ir para o histórico antes da troca. O teste de `applyAgentSnapshot` na Task 5 confere a ordem (salva e só depois carrega).
3. **Agente usando uma sessão expirada ou um id inventado** (`"abc"`, um id de 22 caracteres que nunca existiu): o erro tem que ser claro e mandar abrir uma nova sessão com `start_live_session`. Testes na Task 3 (handlers) e na Task 2 (`update` devolve `not_found`).
4. **Mensagem do navegador malformada** (texto que não é JSON, `type` desconhecido, `code` que não é string, mais de 64 KB): o servidor responde `error` e o código da sessão continua o mesmo. Testes nas Tasks 1 e 2.
5. **Config do agente com `securityLevel: "loose"`** (ou `htmlLabels` com `<script>`): o DiagramTik força `strict`. Teste de `buildMermaidInitConfig` na Task 5.

---

## Estrutura de arquivos

**`diagramtik-mcp`**

| Arquivo | Responsabilidade |
|---|---|
| `src/live/protocol.ts` | tipos e constantes da sessão, `generateSessionId`, `isValidSessionId`, `isAllowedOrigin`, `buildLiveUrl`, `parseClientMessage`, `RateLimiter`. Puro. |
| `src/live/live-session.ts` | Durable Object `LiveSession`: RPC (`start`, `update`, `read`), WebSocket com hibernação, alarme |
| `src/live/gateway.ts` | interface `LiveSessionGateway` e `createLiveSessionGateway(namespace)` |
| `src/tools/validation.ts` | `validateDiagramInput`, extraída de `handlers.ts` e usada pelos dois arquivos de handlers |
| `src/tools/live-handlers.ts` | handlers puros de `start_live_session`, `update_live_diagram` e `read_live_diagram` |
| `src/server.ts` | `createServer(gateway)` registra as 7 ferramentas |
| `src/env.ts` | `interface Env { LIVE_SESSIONS: DurableObjectNamespace<LiveSession> }` |
| `src/index.ts` | roteamento: `/mcp`, `/sessions/:id/ws`, `/health`, `/`; exporta `LiveSession` |
| `wrangler.jsonc` | binding e migração do Durable Object |
| `vitest.config.ts` | testes em Node (`test/*.test.ts`) |
| `vitest.workers.config.ts` | testes no runtime do Workers (`test/workers/*.test.ts`) |

**`diagramtik`**

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/live-session.ts` | lógica pura: ler o id da URL, montar a URL do socket, interpretar mensagens, decidir se envia edição, aplicar o snapshot do agente, atraso de reconexão |
| `src/lib/mermaid-config.ts` | `buildMermaidInitConfig`, que força `securityLevel: 'strict'` |
| `src/hooks/use-live-session.ts` | conexão WebSocket, reconexão, envio com debounce e status |
| `src/components/live/live-session-badge.tsx` | selo "Agente conectado" / "Reconectando…" e botão "Desconectar" |
| `src/components/live/live-session-ended.tsx` | aviso de sessão expirada ou inexistente |
| `src/app/edit/page.tsx`, `src/components/layout/app-header.tsx` | usar o hook e mostrar o selo e o aviso |

---

### Task 1: Protocolo e regras da sessão (puro)

**Arquivos:**
- Criar: `src/live/protocol.ts`
- Teste: `test/live-protocol.test.ts`

**Interfaces:**
- Consome: `DIAGRAMTIK_URL`, `MAX_CODE_BYTES`, `MAX_CONFIG_BYTES` (de `src/diagram-link.ts`).
- Produz:
  - `const SESSION_TTL_MS = 7_200_000`, `MAX_SOCKET_MESSAGE_BYTES = 65_536`, `MAX_AGENT_UPDATES_PER_MINUTE = 60`, `MAX_BROWSER_EDITS_PER_MINUTE = 120`, `SESSION_NOT_FOUND_CLOSE_CODE = 4404`
  - `const LIVE_PLACEHOLDER_CODE = 'flowchart TD\n    agent["Waiting for the agent…"]'`
  - `interface LiveSnapshot { code: string; config: string }`
  - `type EditSource = "agent" | "user"`
  - `interface LiveSessionState extends LiveSnapshot { lastEditBy: EditSource; updatedAt: number; browserConnected: boolean }`
  - `type UpdateOutcome = { status: "delivered" | "saved" | "not_found" | "rate_limited" }`
  - `type ServerMessage = { type: "snapshot"; code: string; config: string; source: EditSource } | { type: "error"; message: string } | { type: "ended"; reason: "expired" | "not_found" }`
  - `type ClientMessageResult = { ok: true; snapshot: LiveSnapshot } | { ok: false; error: string }`
  - `function generateSessionId(): string`
  - `function isValidSessionId(value: string): boolean`
  - `function isAllowedOrigin(origin: string | null): boolean`
  - `function buildLiveUrl(sessionId: string): string`
  - `function parseClientMessage(raw: string | ArrayBuffer): ClientMessageResult`
  - `class RateLimiter { constructor(limit: number, windowMs: number, now?: () => number); tryConsume(): boolean }` (janela deslizante)

- [ ] **Passo 1: Criar as branches**

```bash
cd ~/projetos/diagramtik-mcp && git switch -c feat/live-session
cd ~/projetos/diagramtik && git switch master && git pull && git switch -c feat/live-session
```

- [ ] **Passo 2: Escrever os testes que falham**

- `generateSessionId returns 22 url-safe chars, unique`: 100 ids distintos e todos passam em `isValidSessionId`.
- `isValidSessionId rejects other shapes`: `"abc"`, `"a".repeat(23)`, `"a".repeat(21) + "/"` e `""` → `false`.
- `isAllowedOrigin`: `true` para `"https://diagramtik.vercel.app"`, `"http://localhost:3000"` e `"http://127.0.0.1:5173"`; `false` para `null`, `"https://diagramtik.vercel.app.evil.com"`, `"https://evil.com"`, `"http://diagramtik.vercel.app"` e `"https://localhost:3000"`.
- `buildLiveUrl`: `buildLiveUrl(id) === "https://diagramtik.vercel.app/edit?live=" + id`.
- `parseClientMessage accepts an edit`: `'{"type":"edit","code":"flowchart TD\\n A","config":"{}"}'` → `{ ok: true, snapshot: { code: "flowchart TD\n A", config: "{}" } }`.
- `parseClientMessage rejects bad input`: `"not json"`, `'{"type":"hello"}'`, `'{"type":"edit","code":1,"config":"{}"}'`, `'{"type":"edit","code":"x","config":"[]"}'` (config que não é JSON de objeto), código com mais de 50 KB e texto com mais de 64 KB → `ok: false` com `error` não vazio.
- `RateLimiter allows limit per window`: com relógio falso, 60 chamadas a `tryConsume()` → `true`, a 61ª → `false`; avançando o relógio 60.001 ms → `true` de novo.

- [ ] **Passo 3: Rodar e ver falhar**

Rodar: `npx vitest run test/live-protocol.test.ts`
Esperado: FALHA (o módulo não existe).

- [ ] **Passo 4: Implementar `src/live/protocol.ts`**

Origem: comparar com `new URL(origin)`, que lança erro para string inválida, então tratar como `false`. Aceitar `protocol === "https:" && host === "diagramtik.vercel.app"` ou `protocol === "http:" && hostname ∈ {localhost, 127.0.0.1}`. A validação de config é a mesma de `createDiagram`. Por isso, extrair já nesta task `validateDiagramInput(code: string, config?: string): string | null` (devolve a mensagem de erro ou `null`) de `src/tools/handlers.ts` para `src/tools/validation.ts`. `createDiagram` e `parseClientMessage` passam a usá-la, sem mudar nenhuma mensagem, e os testes da etapa 1 continuam passando.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npm test && npx tsc --noEmit`
Esperado: todos os testes PASSAM (incluindo os da etapa 1), sem erro de tipo.

- [ ] **Passo 6: Commit**

```bash
git add src/live/protocol.ts src/tools/validation.ts src/tools/handlers.ts test/live-protocol.test.ts
git commit -m "feat: define o protocolo e as regras da sessão ao vivo"
```

---

### Task 2: Durable Object `LiveSession` + rota do WebSocket

**Arquivos:**
- Criar: `src/live/live-session.ts`, `src/env.ts`, `vitest.workers.config.ts`, `test/workers/live-session.test.ts` (e o `tsconfig` que o pool exigir dentro de `test/workers/`)
- Modificar: `src/index.ts`, `wrangler.jsonc`, `package.json`, `vitest.config.ts`

**Interfaces:**
- Consome: tudo da Task 1.
- Produz:
  - `class LiveSession extends DurableObject<Env>` (de `cloudflare:workers`) com RPC:
    - `start(snapshot: LiveSnapshot): Promise<void>`: grava `{ code, config, lastEditBy: "agent", updatedAt }` e agenda o alarme para `now + SESSION_TTL_MS`
    - `update(change: { code: string; config?: string }): Promise<UpdateOutcome>`: sem estado gravado → `not_found`; acima de 60 por minuto → `rate_limited`; senão grava (sem `config`, mantém a atual), reagenda o alarme, manda `snapshot` com `source: "agent"` para todos os sockets e devolve `delivered` se havia algum socket ou `saved` se não havia
    - `read(): Promise<LiveSessionState | null>`
    - `fetch(request)`: upgrade do WebSocket com `this.ctx.acceptWebSocket(server)`. Sem estado gravado: aceita, envia `ended/not_found` e fecha com `4404`. Com estado: envia o `snapshot` atual com `source` = `lastEditBy`.
    - `webSocketMessage(ws, message)`: `parseClientMessage`. Erro ou limite de edições do navegador estourado → envia `error` só para esse socket. Sucesso → grava com `lastEditBy: "user"`, reagenda o alarme e envia `snapshot` com `source: "user"` para os **outros** sockets.
    - `alarm()`: envia `ended/expired` e `close(4404)` para todos os sockets e depois `this.ctx.storage.deleteAll()`
  - `interface Env { LIVE_SESSIONS: DurableObjectNamespace<LiveSession> }` em `src/env.ts`
  - `src/index.ts` exporta `LiveSession` e atende `GET /sessions/:id/ws`: sem `Upgrade: websocket` → `426`; `Origin` não aceita → `403`; id inválido → `404`; senão repassa para `env.LIVE_SESSIONS.get(env.LIVE_SESSIONS.idFromName(id)).fetch(request)`

- [ ] **Passo 1: Preparar os testes no runtime do Workers**

```bash
npx npm@11 i -D vitest@^4.1 @cloudflare/vitest-pool-workers
```

Em `wrangler.jsonc`, adicionar `"durable_objects": { "bindings": [{ "name": "LIVE_SESSIONS", "class_name": "LiveSession" }] }` e `"migrations": [{ "tag": "v1", "new_sqlite_classes": ["LiveSession"] }]`. Criar `vitest.workers.config.ts` seguindo o README da versão instalada (`node_modules/@cloudflare/vitest-pool-workers/README.md`, seção do Vitest 4), apontando para `wrangler.jsonc` e com `include: ["test/workers/**/*.test.ts"]`. Em `vitest.config.ts`, trocar o `include` por `["test/*.test.ts"]`. Em `package.json`: `"test": "vitest run && vitest run --config vitest.workers.config.ts"`. Rodar `npx vitest run` e confirmar que os testes em Node continuam passando com o Vitest 4.

- [ ] **Passo 2: Escrever os testes que falham** (`test/workers/live-session.test.ts`)

Usar a forma de chamar o Worker e o Durable Object que o README do pool indicar (ex.: `SELF.fetch` e `env.LIVE_SESSIONS`, de `cloudflare:test`). Helper `connect(id, origin = "https://diagramtik.vercel.app")`: faz `fetch` para `/sessions/${id}/ws` com `Upgrade: websocket`, chama `accept()` no `response.webSocket` e junta as mensagens recebidas numa lista.

- `rejects missing upgrade, other origins and malformed ids`: sem `Upgrade` → `426`; `Origin: https://evil.com` → `403`; sem `Origin` → `403`; id `"abc"` → `404`.
- `unknown session ends with not_found`: id válido que nunca teve `start` → recebe `{ type: "ended", reason: "not_found" }` e o evento `close` com código `4404`.
- `browser receives the current snapshot on connect`: `start({ code: "flowchart TD\n A", config: "{}" })` e depois `connect` → primeira mensagem `{ type: "snapshot", code: "flowchart TD\n A", config: "{}", source: "agent" }`.
- `agent update reaches the browser`: com socket aberto, `update({ code: "flowchart TD\n B" })` → `{ status: "delivered" }`, o socket recebe o `snapshot` com `source: "agent"` e `read()` mantém `config: "{}"`.
- `update without a browser is saved`: sem socket → `{ status: "saved" }`, e `read().browserConnected === false`.
- `update on an unknown session is not_found`: → `{ status: "not_found" }`.
- `browser edit is stored as user edit`: o socket envia `{"type":"edit","code":"flowchart TD\n C","config":"{}"}` → `read()` devolve `code` com `C` e `lastEditBy: "user"`. Um segundo socket na mesma sessão recebe o `snapshot` com `source: "user"`.
- `invalid browser messages keep the session unchanged`: `"not json"` e uma edição com código de 60 KB → o socket recebe `{ type: "error" }` e `read().code` continua o anterior.
- `agent updates are limited to 60 per minute`: 60 chamadas a `update` → nenhuma `rate_limited`; a 61ª → `{ status: "rate_limited" }`.
- `alarm expires the session`: com socket aberto, rodar o alarme (`runDurableObjectAlarm`) → o socket recebe `{ type: "ended", reason: "expired" }` e `close` com `4404`, e `read()` devolve `null`.

- [ ] **Passo 3: Rodar e ver falhar**

Rodar: `npx vitest run --config vitest.workers.config.ts`
Esperado: FALHA (`LiveSession` não existe).

- [ ] **Passo 4: Implementar `src/live/live-session.ts`, `src/env.ts` e a rota em `src/index.ts`**

Estado num único registro de `this.ctx.storage` (`put`/`get` na chave `"state"`). Os dois `RateLimiter` ficam em campos da instância. Se a instância hibernar, eles zeram, e isso é aceitável: fica no máximo mais permissivo por um instante. Contar sockets com `this.ctx.getWebSockets().length`.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npm test && npx tsc --noEmit`
Esperado: os testes em Node e no Workers PASSAM, sem erro de tipo.

- [ ] **Passo 6: Commit**

```bash
git add package.json package-lock.json wrangler.jsonc vitest.config.ts vitest.workers.config.ts src/live/live-session.ts src/env.ts src/index.ts test/workers
git commit -m "feat: adiciona o Durable Object da sessão ao vivo com WebSocket"
```

---

### Task 3: Ferramentas MCP da sessão ao vivo

**Arquivos:**
- Criar: `src/live/gateway.ts`, `src/tools/live-handlers.ts`
- Modificar: `src/server.ts`, `src/index.ts`
- Teste: `test/live-handlers.test.ts`

**Interfaces:**
- Consome: `LiveSnapshot`, `LiveSessionState`, `UpdateOutcome`, `generateSessionId`, `isValidSessionId`, `buildLiveUrl`, `LIVE_PLACEHOLDER_CODE` (Task 1); `validateDiagramInput` (Task 1); `DEFAULT_MERMAID_CONFIG`; o RPC de `LiveSession` (Task 2).
- Produz:
  - `interface LiveSessionGateway { start(sessionId: string, snapshot: LiveSnapshot): Promise<void>; update(sessionId: string, change: { code: string; config?: string }): Promise<UpdateOutcome>; read(sessionId: string): Promise<LiveSessionState | null> }`
  - `function createLiveSessionGateway(namespace: DurableObjectNamespace<LiveSession>): LiveSessionGateway` (`idFromName(sessionId)`)
  - `function startLiveSession(gateway, input: { code?: string; config?: string }, newId?: () => string): Promise<ToolResult>`
  - `function updateLiveDiagram(gateway, input: { sessionId: string; code: string; config?: string }): Promise<ToolResult>`
  - `function readLiveDiagram(gateway, input: { sessionId: string }): Promise<ToolResult>`
  - `function createServer(gateway: LiveSessionGateway): McpServer`

- [ ] **Passo 1: Escrever os testes que falham**

Gateway falso em memória: um `Map` que implementa `LiveSessionGateway` e cujo `update` devolve o `UpdateOutcome` que o teste configurar.

- `start creates a session and returns the live link`: `startLiveSession(fake, { code: "flowchart TD\n A" }, () => ID)` → o texto contém `ID` e `buildLiveUrl(ID)`, e o fake guardou `{ code, config: DEFAULT_MERMAID_CONFIG }`.
- `start without code uses the placeholder`: o fake guardou `LIVE_PLACEHOLDER_CODE`.
- `start validates like create_diagram`: `code: "  "` → `isError`; `config: "[]"` → `isError`.
- `update reports delivered and saved`: outcome `delivered` → texto contém `"shown in the user's editor"`; outcome `saved` → texto contém `"not open yet"` e o `liveUrl`.
- `update on unknown or malformed sessions asks for a new one`: outcome `not_found`, e também `sessionId: "abc"` (sem chamar o gateway) → `isError`, e o texto contém `start_live_session`.
- `update rate limited`: outcome `rate_limited` → `isError`, e o texto pede para esperar e mandar menos atualizações.
- `read returns code, config, who edited last and connection`: estado com `lastEditBy: "user"` e `browserConnected: true` → o texto contém o código, a config, `"Last edit by: user"` e `"Editor open: yes"`.
- `read on unknown session`: `null` → `isError` com `start_live_session`.

- [ ] **Passo 2: Rodar e ver falhar**

Rodar: `npx vitest run test/live-handlers.test.ts`
Esperado: FALHA (o módulo não existe).

- [ ] **Passo 3: Implementar `src/live/gateway.ts` e `src/tools/live-handlers.ts`**

Textos curtos, em inglês, para o agente ler. Mensagens exatas:
- start: `"Live session: <id>\nLive link: <liveUrl>\nAsk the user to open the live link now. Then send the full diagram with update_live_diagram; it appears in their editor instantly."`
- delivered: `"Updated. The diagram is shown in the user's editor."`
- saved: `"Saved, but the live link is not open yet. Ask the user to open: <liveUrl>"`
- not found: `"Unknown or expired live session. Start a new one with start_live_session."`
- rate limited: `"Too many updates (limit: 60 per minute). Wait a moment and send fewer, larger updates."`
- read: `"Mermaid code:\n<code>\n\nConfig:\n<config>\n\nLast edit by: <agent|user>\nEditor open: <yes|no>"`

- [ ] **Passo 4: Registrar as ferramentas em `src/server.ts` e ligar o gateway em `src/index.ts`**

`createServer(gateway)` registra as 4 ferramentas da etapa 1 sem mudança e mais estas 3. Schemas: `start_live_session { code: z.string().optional(), config: z.string().optional() }`, `update_live_diagram { sessionId: z.string(), code: z.string(), config: z.string().optional() }`, `read_live_diagram { sessionId: z.string() }`. Descrições (copiar exatamente):
- `start_live_session`: `"Start a live session: the user opens the returned link in DiagramTik and sees every change you send instantly. Show the live link to the user and ask them to open it before drawing. To continue an existing diagram, read it with read_diagram and pass its code here."`
- `update_live_diagram`: `"Replace the diagram in a live session with the full Mermaid code (never a diff). Call read_live_diagram first if the user may have edited it, so you do not overwrite their changes."`
- `read_live_diagram`: `"Read the current diagram of a live session, including the user's own edits, and whether their editor is open."`

Em `src/index.ts`, o handler do MCP passa a ser criado por requisição, porque precisa do `env`: `createMcpHandler(() => createServer(createLiveSessionGateway(env.LIVE_SESSIONS)), { route: "/mcp" })(request, env, ctx)`.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npm test && npx tsc --noEmit`
Esperado: todos os testes PASSAM, sem erro de tipo.

- [ ] **Passo 6: Commit**

```bash
git add src/live/gateway.ts src/tools/live-handlers.ts src/server.ts src/index.ts test/live-handlers.test.ts
git commit -m "feat: adiciona as ferramentas MCP da sessão ao vivo"
```

---

### Task 4: Verificação local do Worker, README e deploy

**Arquivos:**
- Modificar: `README.md`

**Interfaces:**
- Consome: o Worker completo (Tasks 1–3).
- Produz: o Worker publicado com 7 ferramentas e a rota `wss://diagramtik-mcp.diagramtik-mcp.workers.dev/sessions/<id>/ws`.

- [ ] **Passo 1: Verificar localmente**

Rodar `npm run dev` e, em outro terminal:

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --transport http --method tools/list
npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --transport http --method tools/call --tool-name start_live_session --tool-arg 'code=flowchart TD
  A[Pedido] --> B[Pagamento]'
```

Esperado: 7 ferramentas listadas, e `start_live_session` devolve `Live session: <id>`. Com esse id: `npx wscat -c ws://localhost:8787/sessions/<id>/ws -H "Origin: http://localhost:3000"` recebe o `snapshot`. Chamar `update_live_diagram` pelo Inspector faz o `wscat` receber o novo `snapshot` e a ferramenta responder `Updated...`. Sem o `-H Origin`, a conexão é recusada (`403`).

- [ ] **Passo 2: Atualizar o README**

Adicionar as 3 ferramentas na tabela. Trocar "Coming next: live sessions…" por uma seção curta "Live sessions" explicando o fluxo (o agente abre a sessão, você abre o link e vê as mudanças na hora, suas edições voltam para o agente), a expiração de 2 h e que o link é a única chave da sessão. Atualizar "How it works" com o Durable Object.

- [ ] **Passo 3: Commit**

```bash
git add README.md
git commit -m "docs: documenta as ferramentas da sessão ao vivo"
```

- [ ] **Passo 4: Deploy (confirmar com o Junior antes)**

`npm test && npm run deploy`. Esperado: o Wrangler aplica a migração `v1` e mostra o binding `LIVE_SESSIONS`. Repetir o Passo 1 contra a URL publicada, com `wss://` e `Origin: https://diagramtik.vercel.app`. As ferramentas da etapa 1 continuam funcionando, porque o deploy é compatível com o que já estava no ar.

---

### Task 5: DiagramTik: lógica pura da sessão e Mermaid sempre `strict`

Repositório: `~/projetos/diagramtik`, branch `feat/live-session`.

**Arquivos:**
- Criar: `src/lib/live-session.ts`, `src/lib/live-session.test.ts`, `src/lib/mermaid-config.test.ts`, `vitest.config.ts`
- Modificar: `src/lib/mermaid-config.ts`, `src/hooks/use-mermaid-render.ts`, `package.json`

**Interfaces:**
- Consome: o protocolo do WebSocket (restrições globais).
- Produz:
  - `const LIVE_SERVER_URL = process.env.NEXT_PUBLIC_LIVE_SERVER_URL ?? 'wss://diagramtik-mcp.diagramtik-mcp.workers.dev'`
  - `const LIVE_EDIT_DEBOUNCE_MS = 500`
  - `type LiveSnapshot = { code: string; config: string }`
  - `type ServerMessage` (igual ao do protocolo)
  - `function readLiveSessionId(search: string): string | null` (valida com `/^[A-Za-z0-9_-]{22}$/`)
  - `function buildLiveSocketUrl(baseUrl: string, sessionId: string): string` → `${baseUrl}/sessions/${sessionId}/ws`
  - `function parseServerMessage(raw: unknown): ServerMessage | null`
  - `function shouldSendEdit(current: LiveSnapshot, lastSynced: LiveSnapshot): boolean`
  - `function applyAgentSnapshot(snapshot: LiveSnapshot, deps: { current: () => LiveSnapshot; saveToHistory: (s: LiveSnapshot) => void; load: (s: LiveSnapshot) => void }): void`
  - `function nextReconnectDelay(attempt: number): number | null` → 1000, 2000, 4000, 8000, 16000 para as tentativas 0 a 4, e `null` a partir da 5
  - `function buildMermaidInitConfig(config: MermaidConfig, rough: boolean): MermaidConfig` em `mermaid-config.ts`

- [ ] **Passo 1: Instalar o Vitest**

`npm i -D vitest`. `vitest.config.ts` com `environment: 'node'`, alias `@` → `./src` e `include: ['src/**/*.test.ts']`. Em `package.json`: `"test": "vitest run"`.

- [ ] **Passo 2: Escrever os testes que falham**

`src/lib/live-session.test.ts`:
- `readLiveSessionId`: `"?live=" + ID22` → `ID22`; `""`, `"?live=abc"`, `"?live="` e `"?other=1"` → `null`.
- `buildLiveSocketUrl`: `("ws://localhost:8787", ID)` → `"ws://localhost:8787/sessions/" + ID + "/ws"`.
- `parseServerMessage`: aceita os três formatos do protocolo; devolve `null` para `"x"`, `'{"type":"snapshot","code":1}'` e `'{"type":"ended","reason":"other"}'`.
- `shouldSendEdit`: `false` se `code` e `config` forem iguais aos do último sincronizado; `true` se qualquer um mudar.
- `applyAgentSnapshot saves before loading`: com spies, `saveToHistory` é chamado com o estado atual **antes** de `load` ser chamado com o snapshot. Se o snapshot for igual ao atual, nenhum dos dois é chamado.
- `nextReconnectDelay`: `[0,1,2,3,4].map(nextReconnectDelay)` → `[1000,2000,4000,8000,16000]`; `nextReconnectDelay(5) === null`.

`src/lib/mermaid-config.test.ts`:
- `buildMermaidInitConfig forces strict security`: `buildMermaidInitConfig({ securityLevel: 'loose', theme: 'dark' }, false)` → `securityLevel === 'strict'`, `theme === 'dark'` e `startOnLoad === false`; com `rough: true`, `look === 'handDrawn'`.

- [ ] **Passo 3: Rodar e ver falhar**

Rodar: `npx vitest run`
Esperado: FALHA (as funções não existem).

- [ ] **Passo 4: Implementar `src/lib/live-session.ts` e `buildMermaidInitConfig`**

Em `use-mermaid-render.ts`, trocar o objeto montado em `mermaid.initialize({...})` por `buildMermaidInitConfig(config, rough)`. Em `buildMermaidInitConfig`, comentar o porquê: a config pode vir de um link ou de um agente, e `securityLevel: 'strict'` é o que faz o Mermaid sanitizar o HTML dos rótulos. Por isso ele é aplicado por último e não pode ser sobrescrito.

- [ ] **Passo 5: Rodar e ver passar**

Rodar: `npx vitest run && npx tsc --noEmit && npm run lint`
Esperado: PASSA, sem erros.

- [ ] **Passo 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/live-session.ts src/lib/live-session.test.ts src/lib/mermaid-config.ts src/lib/mermaid-config.test.ts src/hooks/use-mermaid-render.ts
git commit -m "feat: adiciona a lógica da sessão ao vivo e força o Mermaid em modo strict"
```

---

### Task 6: DiagramTik: hook, selo, aviso e verificação ponta a ponta

**Arquivos:**
- Criar: `src/hooks/use-live-session.ts`, `src/components/live/live-session-badge.tsx`, `src/components/live/live-session-ended.tsx`
- Modificar: `src/app/edit/page.tsx`, `src/components/layout/app-header.tsx`

**Interfaces:**
- Consome: tudo da Task 5; `useDiagramStore` (`code`, `config`, `setCode`, `setConfig`); `useHistoryStore().addEntry('auto', …)`.
- Produz:
  - `type LiveStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'ended'`
  - `function useLiveSession(): { status: LiveStatus; endReason: 'expired' | 'not_found' | null; disconnect: () => void }`
  - `AppHeader` ganha a prop `liveSlot?: ReactNode`, renderizada antes do botão do GitHub

- [ ] **Passo 1: Implementar `useLiveSession`**

Sem `?live=` válido → `idle` e nada acontece. Com id: abre `new WebSocket(buildLiveSocketUrl(LIVE_SERVER_URL, id))`. Ao receber `snapshot`, chama `applyAgentSnapshot` com `saveToHistory = (s) => addEntry('auto', s)` e `load = (s) => { setCode(s.code); setConfig(s.config) }`. Isso vale para snapshot com `source: "user"` também, porque vem de outra aba. Depois atualiza `lastSynced`. Assina o `useDiagramStore` e, com debounce de `LIVE_EDIT_DEBOUNCE_MS`, envia `{ type: "edit", code, config }` só se `shouldSendEdit(current, lastSynced)`; após enviar, atualiza `lastSynced`. `error` → `console.warn` (o editor segue funcionando). `ended` ou `close` com `4404` → `status: 'ended'` com o `reason` e sem reconectar. Outro `close` → `reconnecting` e nova tentativa com `nextReconnectDelay`; com `null`, `ended`. `disconnect()` fecha o socket, remove `live` da URL com `history.replaceState` (mantendo o `#pako:`) e volta a `idle`. O snapshot que chega ao conectar substitui o estado vindo do hash ou do localStorage, e esse estado vai antes para o histórico.

- [ ] **Passo 2: Implementar o selo, o aviso e ligar na página**

`LiveSessionBadge` (status `connecting`, `connected` ou `reconnecting`): ponto colorido + texto `Agente conectado` / `Conectando…` / `Reconectando…`, e botão `Desconectar` (variante `ghost`, `size="sm"`). Seguir a identidade visual do header atual (tokens `bg-panel`, `border`, `muted-foreground`). `LiveSessionEnded` (status `ended`): faixa abaixo do header com `Esta sessão ao vivo expirou ou não existe. Peça ao agente para abrir uma nova.` (para `not_found`, `Esta sessão ao vivo não existe ou já expirou.`) e botão `Fechar`, que chama `disconnect()`. Em `edit/page.tsx`: `const live = useLiveSession()`, passando o selo em `liveSlot` e mostrando o aviso entre o header e o `main`.

- [ ] **Passo 3: Verificar no navegador, ponta a ponta (skill webapp-testing)**

Subir `npm run dev` no `diagramtik-mcp` (8787) e, no `diagramtik`, criar `.env.local` com `NEXT_PUBLIC_LIVE_SERVER_URL=ws://localhost:8787` e rodar `npm run dev` (3000). Pelo Inspector, chamar `start_live_session` e abrir `http://localhost:3000/edit?live=<id>`. Conferir, com screenshot de cada passo:
1. O selo mostra "Agente conectado" e o editor mostra o código inicial.
2. `update_live_diagram` muda o editor e o preview em menos de 1 s, e o Histórico ganhou uma entrada automática com o estado anterior.
3. Digitar no editor e, depois de cerca de 1 s, `read_live_diagram` devolver o texto digitado com `Last edit by: user`.
4. Logo depois do passo 2, sem digitar nada, `read_live_diagram` diz `Last edit by: agent` (sem eco).
5. `http://localhost:3000/edit?live=AAAAAAAAAAAAAAAAAAAAAA` mostra o aviso de sessão inexistente, e o editor continua funcionando.
6. "Desconectar" remove o selo e o `?live=` da URL.
7. Um `update_live_diagram` com `config: '{"securityLevel":"loose"}'` e um rótulo `A["<img src=x onerror=alert(1)>"]` não dispara o `alert`.

Rodar `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`. Esperado: tudo PASSA.

- [ ] **Passo 4: Commit**

```bash
git add src/hooks/use-live-session.ts src/components/live src/app/edit/page.tsx src/components/layout/app-header.tsx
git commit -m "feat: conecta o editor à sessão ao vivo do agente"
```

- [ ] **Passo 5: Publicar (confirmar com o Junior antes)**

Pré-requisito: Task 4 publicada. Merge de `feat/live-session` na `master` do `diagramtik` e push, o que dispara o deploy na Vercel. No `diagramtik-mcp`: merge de `feat/live-session` na `main` e push.

- [ ] **Passo 6: Verificação em produção (seção 9 da spec)**

Num Claude Code conectado à URL pública: "desenha ao vivo o fluxo de pagamento com antifraude". Esperado: o agente chama `start_live_session` e mostra o link; o diagrama aparece e muda ao vivo em `https://diagramtik.vercel.app/edit?live=…`; uma edição feita à mão é lida pelo agente com `read_live_diagram`. Também conferir: uma conexão `wscat` com `Origin: https://evil.com` é recusada; um link com id inventado mostra o aviso; e o `/health` responde depois de horas sem uso.

---

## Fora desta etapa

Página `/mcp` no DiagramTik e o README final (etapa 3), limite de uso por IP no `/mcp`, validação da sintaxe Mermaid no servidor (a spec deixa opcional, e o DiagramTik já mostra o erro), botão "Conectar agente" iniciado pelo DiagramTik, vídeo e card no portfólio (etapa 4).
