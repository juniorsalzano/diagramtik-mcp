# Design: DiagramTik MCP

**Data:** 14/12/2026
**Status:** aprovado pelo Junior em 14/12/2026

## 1. Intenção e porquê

Um servidor MCP **público e sempre no ar** que deixa agentes de IA (Claude, Claude Code, Cursor, VS Code e qualquer cliente MCP) criarem e editarem diagramas Mermaid no **DiagramTik** (https://diagramtik.vercel.app).

Ele existe principalmente para o portfólio (`my-app`):

- é o primeiro projeto de **código aberto** da seção Projetos (os outros três são privados);
- mostra que o Junior **constrói** ferramentas para agentes de IA, e não só usa (isso fecha o "Passo 5" de `my-app/docs/next-steps.md`);
- conecta com um projeto que já está no ar (o DiagramTik).

Regra principal: **tem que estar rodando de verdade, 24 horas, com custo zero.** Não pode ser algo que só roda na máquina do Junior, nem um vídeo gravado de algo que não existe.

## 2. Objetivos

1. Qualquer pessoa adiciona a URL do servidor no seu cliente MCP, sem login, e começa a usar.
2. **Por link:** o agente gera um diagrama e devolve um link que abre direto no DiagramTik (`/edit` para editar, `/view` para mostrar), e consegue ler um link existente para alterar o diagrama.
3. **Ao vivo:** o agente abre uma sessão, a pessoa abre o link da sessão no DiagramTik e **cada mudança do agente aparece na hora no editor**. O caminho de volta também funciona: a pessoa edita na mão e o agente lê o estado atual para continuar dali.
4. Uma página pública explica como conectar, em cada cliente.
5. Entrar no portfólio como card próprio, com um vídeo curto do agente desenhando ao vivo.

## 3. Fora do escopo (v1)

- Contas, login ou OAuth no MCP.
- Guardar diagramas no servidor. O diagrama vive no link; a sessão ao vivo é temporária.
- Gerar PNG/SVG no servidor. O Mermaid precisa de navegador; fica para uma v2.
- Colaboração entre várias pessoas humanas na mesma sessão. É uma pessoa + um agente.
- Qualquer infraestrutura paga.

## 4. O que faria o projeto ser um fracasso, mesmo funcionando

- Custar dinheiro, ou "dormir" e falhar quando alguém testar.
- Ser demo de mentira: card com vídeo de algo que não funciona na URL publicada.
- Expor o código do DiagramTik, que continua privado.
- Deixar alguém escrever no editor de outra pessoa sem ter recebido o link da sessão.
- Texto do card ou do README que exagere o que o projeto faz (ex.: "usado por milhares").

## 5. Restrições

- **Custo zero:** plano grátis do Cloudflare Workers (100 mil requisições/dia; Durable Objects só na versão com SQLite; 10 ms de CPU por requisição no Worker).
- **Compatibilidade de link:** o formato precisa ser o mesmo do DiagramTik (`#pako:<base64url(deflate(json))>`, compatível com mermaid.live). Ver `diagramtik/src/lib/diagram-state.ts`: o JSON tem `code`, `mermaid` (config em texto JSON) e os campos `grid`, `rough`, `panZoom`, `autoSync`, `updateDiagram`.
- **Código em inglês**; documentos de spec/plano em português (convenção do Junior).
- **Commits** com prefixo Conventional Commits e texto em português; branches `tipo/descricao-em-ingles`.

## 6. Abordagens consideradas

| | Abordagem | Prós | Contras | Decisão |
|---|---|---|---|---|
| **A** | Um Worker do Cloudflare: MCP sem estado em `/mcp` (`createMcpHandler` do SDK `agents`) + um Durable Object por sessão ao vivo, com WebSocket em modo de hibernação | Grátis, sempre no ar, um deploy só, repositório 100% aberto, tempo real de verdade | Dois projetos para mexer (o servidor e o DiagramTik) | **Escolhida** |
| B | MCP como rota do DiagramTik na Vercel + Ably/Pusher para o tempo real | Uma plataforma a menos | Função da Vercel não segura WebSocket, então depende de terceiro; o código ficaria no repositório privado | Descartada |
| C | Worker sem Durable Objects; o navegador consulta uma chave a cada 1–2 s | Mais simples | Não é ao vivo de verdade; as consultas esgotam a cota grátis (KV tem só 1.000 escritas/dia) | Descartada |

Observação: o `McpAgent` do SDK foi descontinuado pela Cloudflare; o caminho recomendado hoje é o `createMcpHandler`, sem estado. Isso combina com o design: o MCP não guarda nada, e o estado da sessão ao vivo fica no Durable Object.

## 7. Como funciona

### 7.1 Visão geral

```
 Cliente MCP (Claude, Cursor…)            Navegador com o DiagramTik
            │  HTTP (Streamable HTTP)                  ▲  WebSocket
            ▼                                          │
 ┌──────────────────── Worker diagramtik-mcp ─────────────────────┐
 │  /mcp   → ferramentas MCP (sem estado)                         │
 │  /sessions/:id/ws → repassa para o Durable Object da sessão    │
 │                                                                │
 │  LiveSession (Durable Object, 1 por sessão)                    │
 │   - guarda o código atual do diagrama (SQLite)                 │
 │   - envia cada mudança do agente para o navegador              │
 │   - recebe as edições da pessoa                                │
 │   - expira sozinho (alarme)                                    │
 └────────────────────────────────────────────────────────────────┘
```

### 7.2 Ferramentas MCP

| Ferramenta | O que faz | Retorna |
|---|---|---|
| `create_diagram` | Recebe código Mermaid (e config opcional) | `editUrl`, `viewUrl` |
| `read_diagram` | Recebe um link do DiagramTik ou do mermaid.live | `code`, `config` |
| `list_diagram_types` | Lista os tipos de diagrama suportados | nomes + uma linha de descrição |
| `get_syntax` | Recebe um tipo (ex.: `sequence`) | exemplo e regras principais da sintaxe |
| `start_live_session` | Abre uma sessão ao vivo, opcionalmente já com um diagrama inicial | `sessionId`, `liveUrl` para a pessoa abrir |
| `update_live_diagram` | Recebe `sessionId` + código completo | confirmação; se o navegador estiver conectado, informa que foi entregue |
| `read_live_diagram` | Recebe `sessionId` | código atual (inclui edições feitas pela pessoa) e se o navegador está conectado |

As descrições das ferramentas devem orientar o agente: pedir à pessoa para abrir o `liveUrl` antes de desenhar, e chamar `read_live_diagram` antes de alterar, para não apagar o que a pessoa editou.

### 7.3 Sessão ao vivo

**Como começa (decisão: pelo agente):**
1. A pessoa pede "desenha ao vivo…". O agente chama `start_live_session`.
2. O agente mostra o `liveUrl` (ex.: `https://diagramtik.vercel.app/edit?live=<sessionId>`).
3. A pessoa abre o link. O DiagramTik conecta por WebSocket e mostra um selo "Agente conectado", com um botão de desconectar.
4. Cada `update_live_diagram` substitui o código no editor na hora.

Começar pelo botão "Conectar agente" no DiagramTik fica fora da v1, porque o fluxo pelo agente já cobre o caso de um diagrama existente: o agente usa `read_diagram` no link e abre a sessão com esse código.

**Mudanças ao mesmo tempo:** vale a última escrita, sempre com o código inteiro (sem mesclar). Para a pessoa não perder trabalho, antes de aplicar uma mudança do agente o DiagramTik salva o estado anterior no histórico que já existe (`src/stores/history.ts`), como entrada automática. As edições da pessoa vão para a sessão com debounce de cerca de 500 ms, igual ao que o `use-url-state-sync.ts` já faz com a URL.

**Segurança da sessão:**
- `sessionId` aleatório com pelo menos 128 bits (ex.: `crypto.randomUUID()`), impossível de adivinhar. Quem tem o link pode escrever: isso é esperado, porque a pessoa é quem recebe o link do agente.
- A sessão expira após 2 horas sem atividade. Um alarme do Durable Object apaga os dados.
- O WebSocket só aceita conexões vindas da origem do DiagramTik (header `Origin`), além do ambiente local de desenvolvimento.
- Tamanho máximo do código: 50 KB por mensagem.
- Limite de atualizações por sessão (ex.: 60 por minuto) para proteger a cota grátis.

**Segurança do conteúdo:** o código vindo do agente entra no editor como se a pessoa tivesse digitado. O Mermaid do DiagramTik hoje não define `securityLevel`, então usa o padrão `strict`, que sanitiza o HTML. **Isso precisa continuar assim**, e vale um comentário no código do DiagramTik dizendo por quê.

### 7.4 Mudanças no DiagramTik (repositório privado)

- Um hook novo (ex.: `useLiveSession`) que lê `?live=` da URL, conecta no WebSocket, aplica as mudanças com `setCode` e envia as edições da pessoa com debounce.
- Selo "Agente conectado / desconectado" e botão de desconectar no cabeçalho.
- Entrada automática no histórico antes de cada mudança do agente.
- Uma página `/mcp` com a URL para copiar e as instruções por cliente (Claude, Claude Code, Cursor, VS Code), na identidade visual do DiagramTik. Ela é o link "Como conectar" do card do portfólio.

### 7.5 Mudanças no portfólio (`my-app`), depois que o ao vivo estiver publicado

- Card novo "DiagramTik MCP" na seção Projetos, com o botão "Ver código" (o `sourceUrl` já existe no card) e "Como conectar".
- Prévia em **vídeo** curto, sem som e em loop (o card hoje só aceita imagem): adicionar o tipo `video` na prévia, com imagem de capa e sem tocar sozinho para quem ativou "reduzir movimento" no sistema.
- Versão em inglês do card.

## 8. Estrutura do repositório (`diagramtik-mcp`)

- TypeScript, Wrangler, SDK `agents` + `@modelcontextprotocol/server` + `zod`, `pako`.
- `src/index.ts`: roteamento do Worker (`/mcp`, `/sessions/...`, `/health`).
- `src/tools/`: uma ferramenta por arquivo.
- `src/live-session.ts`: o Durable Object.
- `src/diagram-link.ts`: codificar e decodificar links, **compatível com o DiagramTik**.
- `src/syntax/`: exemplos e regras por tipo de diagrama (os exemplos do DiagramTik em `sample-diagrams.ts` podem servir de base, copiados para cá).
- Testes com Vitest no runtime do Workers (`@cloudflare/vitest-pool-workers`).
- README em inglês, com "como conectar", ferramentas e diagrama da arquitetura (feito no próprio DiagramTik).
- Licença MIT.

## 9. Como saber que funcionou

- `create_diagram` gera um link que abre corretamente no DiagramTik publicado. Teste com um link real do DiagramTik (ex.: o do card do portfólio) nos dois sentidos: decodificar e codificar de novo.
- Num cliente MCP real (Claude Code), conectado pela URL pública: o agente abre uma sessão, a pessoa abre o link e o diagrama aparece e muda ao vivo; a pessoa edita e o agente lê a edição.
- Link de sessão expirada mostra uma mensagem clara no DiagramTik, e não um editor quebrado.
- Conexão WebSocket de outra origem é recusada.
- O serviço responde depois de horas sem uso (não dorme).

## 10. Decisões tomadas por mim (Claude), para o Junior conferir

- Plataforma: Cloudflare Workers + Durable Objects (abordagem A).
- Sessão começa pelo agente; o botão "Conectar agente" no DiagramTik fica para depois.
- Conflito resolvido com "vale a última escrita" + histórico automático antes de cada mudança do agente.
- Página "Como conectar" dentro do DiagramTik (`/mcp`), e não no Worker.
- Expiração de 2 h, limite de 50 KB, limite de 60 atualizações por minuto.
- README em inglês, licença MIT, nome do repositório `diagramtik-mcp`.

## 11. Fica a critério de quem implementar

- Validar a sintaxe Mermaid no servidor: só se o parser do Mermaid rodar no Worker sem DOM e dentro do limite de CPU. Se não rodar, a v1 sai sem validação e o DiagramTik mostra o erro.
- Como limitar uso por IP no MCP (ex.: binding de rate limiting do Cloudflare, se estiver no plano grátis).
- Contador público de diagramas criados para a página `/mcp`: opcional.
- Formato exato das mensagens do WebSocket.

## 12. Ordem de entrega

1. Servidor com as ferramentas de link (`create_diagram`, `read_diagram`, `list_diagram_types`, `get_syntax`), publicado no Workers.
2. Sessão ao vivo: Durable Object no servidor + hook e selo no DiagramTik.
3. Página `/mcp` no DiagramTik + README.
4. Gravação do vídeo e card no portfólio.

O card só entra no portfólio depois da etapa 2 estar no ar.
