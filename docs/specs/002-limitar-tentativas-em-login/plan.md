# Plan: limite de tentativas por IP em login e cadastro (429)
De: `refine.md`, `feature-spec.md` (contrato `005-contrato-limitar-tentativas-em`) e `spec.md` (issue #4 da `api`).
Alvo: `api` (jeferaupp/api), branch `factory/api-4-limitar-tentativas-em-login`.

Ambiente assumido: Linux/WSL2, Node 24 (npm 11), NestJS 12.6.3, Jest 30, supertest 7. Nenhuma dependência nova.

Regras gerais para o builder:
- Todos os comandos rodam na raiz do repositório (o worktree). O worktree não tem `node_modules`: rode `npm ci --no-audit --no-fund` uma vez antes do primeiro teste (as linhas da prova já fazem isso quando a pasta falta).
- Ao fim de cada passo, rode as linhas `[N]` do bloco `validate` e faça um commit só daquele passo.
- Não altere `package.json`, `package-lock.json`, `compose.yaml`, `src/main.ts`, `src/app.setup.ts`, `src/validation.ts`, `src/auth/auth.controller.spec.ts` nem `src/health/health.controller.spec.ts`.
- Interface TypeScript usada como tipo de parâmetro em método decorado (por exemplo `@Req() request: ClientIpRequest`) precisa vir de `import type`, senão o `tsc` acusa TS1272 (veja como `AuthenticatedRequest` é importado em `src/auth/auth.controller.ts`).
- Comentários em pt-BR, identificadores em inglês, descrições de teste (`describe`/`it`) em pt-BR, como em `src/auth/auth.controller.spec.ts`.
- Não use `@nestjs/throttler`, `req.ip`, `app.set('trust proxy')` nem `setInterval`.

## Arquivos que mudam
- `src/auth/client-ip.ts` (novo)
- `src/auth/client-ip.spec.ts` (novo)
- `src/auth/clock.ts` (novo)
- `src/auth/attempt-limiter.ts` (novo)
- `src/auth/attempt-limiter.spec.ts` (novo)
- `src/auth/attempt-limit.guard.ts` (novo)
- `src/auth/login-attempts.spec.ts` (novo)
- `src/auth/register-attempts.spec.ts` (novo)
- `src/auth/auth.messages.ts`
- `src/auth/auth.controller.ts`
- `src/auth/auth.module.ts`
- `src/testing/create-test-app.ts`
- `README.md`

## Ordem do trabalho
- [ ] 1. Criar a resolução do IP do cliente em `src/auth/client-ip.ts`, com testes unitários (R1).
  - Exportar `interface ClientIpRequest { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }`. Não importar tipos do `express`.
  - Exportar `function normalizeIp(ip: string): string`: se o valor começa com `::ffff:` (sem diferenciar maiúsculas) e o resto passa em `isIPv4` de `node:net`, devolve o resto; senão devolve o valor como veio.
  - Exportar `function resolveClientIp(request: ClientIpRequest): string`:
    - lê `request.headers['x-forwarded-for']`; se for array, junta os itens com `,`;
    - divide por `,`, pega o último pedaço e aplica `trim()`; se `isIP` de `node:net` devolver diferente de `0`, retorna `normalizeIp` desse valor;
    - sem cabeçalho, cabeçalho vazio ou último valor inválido: retorna `normalizeIp(request.socket?.remoteAddress ?? '')`. String vazia é uma chave válida (todos os pedidos sem endereço dividem a mesma contagem).
  - `src/auth/client-ip.spec.ts`, `describe('resolveClientIp')`, com objetos literais como request:
    - `'203.0.113.9, 10.0.0.1'` devolve `10.0.0.1`;
    - `'10.0.0.1 ,  10.0.0.2  '` devolve `10.0.0.2` (espaços nas pontas);
    - array `['203.0.113.9', '10.0.0.3']` devolve `10.0.0.3`;
    - `'2001:db8::1'` devolve `2001:db8::1`;
    - `'::ffff:10.1.2.3'` devolve `10.1.2.3`, e `'::FFFF:10.1.2.3'` também;
    - `'10.0.0.1, not-an-ip'` com `socket.remoteAddress` `'::ffff:127.0.0.1'` devolve `127.0.0.1`;
    - sem cabeçalho e `remoteAddress` `'192.0.2.7'` devolve `192.0.2.7`;
    - sem cabeçalho e sem `socket` devolve `''`.
- [ ] 2. Criar o relógio injetável e o limitador em memória, registrá-los no `AuthModule` e deixar o `createTestApp` trocar o relógio (R2, R3).
  - `src/auth/clock.ts`: classe `@Injectable() Clock` com o método `now(): number`, que devolve `Date.now()`.
  - `src/auth/attempt-limiter.ts`:
    - constantes exportadas: `LOGIN_MAX_FAILURES = 20`, `LOGIN_WINDOW_MS = 15 * 60 * 1000`, `REGISTER_MAX_CALLS = 30`, `REGISTER_WINDOW_MS = 60 * 60 * 1000`;
    - classe exportada `FixedWindowCounter` (sem decorator), com `constructor(private readonly limit: number, private readonly windowMs: number)` e um campo de instância `entries = new Map<string, { start: number; count: number }>()`. Métodos:
      - `isBlocked(key: string, now: number): boolean`: descarta a entrada se `now - start >= windowMs`; devolve `true` se a entrada existe e `count >= limit`;
      - `hit(key: string, now: number): void`: descarta a entrada vencida pela mesma regra; sem entrada, cria `{ start: now, count: 1 }`; com entrada, soma 1 em `count`;
    - classe exportada `@Injectable() AttemptLimiter` com `constructor(private readonly clock: Clock)` e dois campos de instância `login = new FixedWindowCounter(LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS)` e `register = new FixedWindowCounter(REGISTER_MAX_CALLS, REGISTER_WINDOW_MS)`. Métodos públicos, todos usando `this.clock.now()`: `isLoginBlocked(ip: string): boolean`, `recordLoginFailure(ip: string): void`, `isRegisterBlocked(ip: string): boolean`, `recordRegisterCall(ip: string): void`;
    - nenhum `Map`, objeto ou contador no escopo do módulo: só dentro das instâncias. Sem `setInterval` nem `setTimeout`.
  - `src/auth/auth.module.ts`: acrescentar `Clock` e `AttemptLimiter` em `providers` (junto de `AuthService` e `JwtAuthGuard`).
  - `src/testing/create-test-app.ts`:
    - exportar `interface TestAppOptions { now?: () => number }` e mudar a assinatura para `createTestApp(options: TestAppOptions = {}): Promise<TestApp>`;
    - quando `options.now` existe, encadear `.overrideProvider(Clock).useValue({ now: options.now })` no builder antes do `compile()`; sem a opção, o comportamento atual fica igual. As chamadas `createTestApp()` existentes não mudam.
  - `src/auth/attempt-limiter.spec.ts`, `describe('AttemptLimiter')`, instanciando `new AttemptLimiter({ now: () => current })` com uma variável `let current` controlada pelo teste:
    - 19 `recordLoginFailure('10.0.0.1')` deixam `isLoginBlocked` em `false`; a 20ª deixa em `true`; `isLoginBlocked('10.0.0.2')` continua `false`;
    - janela de login: falhas no tempo `t0`; em `t0 + LOGIN_WINDOW_MS - 1` continua bloqueado; em `t0 + LOGIN_WINDOW_MS` não está mais, e uma falha nova abre janela que começa nesse instante (19 falhas depois disso ainda não bloqueiam);
    - a janela começa no primeiro evento: 10 falhas em `t0`, 10 em `t0 + 10 min`; em `t0 + 15 min` o IP já está liberado;
    - cadastro: 30 `recordRegisterCall` bloqueiam e 29 não; bloqueado em `t0 + REGISTER_WINDOW_MS - 1` e liberado em `t0 + REGISTER_WINDOW_MS`;
    - contagens separadas: 20 falhas de login no IP não bloqueiam o cadastro dele, e 30 cadastros não bloqueiam o login;
    - `grep` no passo garante que `setInterval` não aparece em `src/auth`.
- [ ] 3. Aplicar o limite de login: mensagem, guard, registro do `401` no controller e testes HTTP (R1, R4, R6, R7, R8).
  - `src/auth/auth.messages.ts`: acrescentar `LOGIN_RATE_LIMIT_MESSAGE = 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.'` e `REGISTER_RATE_LIMIT_MESSAGE = 'Muitas tentativas de cadastro. Aguarde e tente novamente mais tarde.'` (a segunda é usada no passo 4).
  - `src/auth/attempt-limit.guard.ts`:
    - função interna `tooManyRequests(message: string): HttpException`, que cria `new HttpException({ statusCode: 429, message, error: 'Too Many Requests' }, HttpStatus.TOO_MANY_REQUESTS)`. O objeto passado vira o corpo inteiro, sem campos extras;
    - classe `@Injectable() LoginAttemptsGuard implements CanActivate`, com `constructor(private readonly limiter: AttemptLimiter)`. Em `canActivate(context)`: pega o request com `context.switchToHttp().getRequest<ClientIpRequest>()`, resolve o IP com `resolveClientIp` e lança `tooManyRequests(LOGIN_RATE_LIMIT_MESSAGE)` se `limiter.isLoginBlocked(ip)`; senão devolve `true`. Não conta nada. Siga o formato de `JwtAuthGuard` em `src/auth/auth.guard.ts`.
  - `src/auth/auth.module.ts`: acrescentar `LoginAttemptsGuard` em `providers`.
  - `src/auth/auth.controller.ts`:
    - injetar `AttemptLimiter` no construtor, ao lado de `AuthService`;
    - no `login`: decorar com `@UseGuards(LoginAttemptsGuard)`; receber também `@Req() request: ClientIpRequest` (`import type`); tornar o método `async`; dentro de `try`, fazer `return await this.auth.login(dto)` (o `await` é obrigatório: sem ele a rejeição não chega ao `catch` e a falha não é contada); no `catch`, se o erro for `instanceof UnauthorizedException`, chamar `this.limiter.recordLoginFailure(resolveClientIp(request))`; relançar o erro sempre. `200` não conta, e o `400` do `ValidationPipe` nem chega ao método.
  - `src/auth/login-attempts.spec.ts`, `describe('Limite de tentativas de login (HTTP)')`:
    - um app novo por teste: `beforeEach` define `process.env.JWT_SECRET = 'segredo-dos-testes'`, zera `let current = 1_000_000` e chama `createTestApp({ now: () => current })`; `afterEach` fecha o app. Assim a contagem do par TCP do supertest não vaza entre testes nem para `auth.controller.spec.ts`;
    - helpers locais: `register(ip, body)` e `login(ip, body)` que fazem `POST` com `.set('X-Forwarded-For', ip)`; constante `LOGIN_BLOCKED_BODY = { statusCode: 429, message: LOGIN_RATE_LIMIT_MESSAGE, error: 'Too Many Requests' }`; senha `'segredo123'`. Cada teste usa IPs próprios de `10.0.0.0/8`;
    - testes com muitas chamadas passam `30_000` como timeout no terceiro argumento do `it` (cada login roda `scrypt`);
    - (a) cadastra `ana@ex.com` por um IP de cadastro; 20 logins com senha errada do IP A, cada um `401`; o 21º com a senha correta sai `429`, `toEqual(LOGIN_BLOCKED_BODY)` e `body.accessToken` indefinido; o login de `ninguem@ex.com` do IP A sai `429` com corpo `toEqual` ao da resposta anterior; o login correto do IP B sai `200`;
    - (b) do IP C: 19 × `401`, 5 × `200` com a senha correta, 3 × `400` (corpo sem `password`), 1 × `401` (ainda `401`) e então `429` com a senha correta;
    - (d) login: 20 × `401` com `current` fixo; `current += LOGIN_WINDOW_MS - 1` e o login correto sai `429`; `current += 1` e o login correto sai `200`;
    - (e) resolução do IP pelo HTTP:
      - 20 falhas com `X-Forwarded-For: 203.0.113.9, 10.0.5.1`; o login correto com `10.0.5.1` sai `429` e com `203.0.113.9` sai `200`;
      - 20 falhas com `X-Forwarded-For: 10.0.5.2, not-an-ip`; o login correto sem `X-Forwarded-For` (par TCP do supertest) sai `429`, e com `10.0.5.2` sai `200`;
      - 20 falhas com `::ffff:10.1.2.3`; o login correto com `10.1.2.3` sai `429`;
    - (f) e R7: com o IP F bloqueado no login (20 × `401`), um token obtido por outro IP é usado em `GET /auth/me` com `X-Forwarded-For` do IP F e sai `200` com o usuário; `GET /health` com o IP F sai `200` com `{ status: 'ok' }`.
- [ ] 4. Aplicar o limite de cadastro com guard que conta na entrada, testes HTTP e conferir a suíte existente (R5, R6, R8, R9).
  - `src/auth/attempt-limit.guard.ts`: classe `@Injectable() RegisterAttemptsGuard implements CanActivate`, mesmo construtor. Em `canActivate`: resolve o IP; se `limiter.isRegisterBlocked(ip)`, lança `tooManyRequests(REGISTER_RATE_LIMIT_MESSAGE)` sem contar; senão chama `limiter.recordRegisterCall(ip)` e devolve `true`. Como o guard roda antes do `ValidationPipe`, `201`, `400` e `409` contam.
  - `src/auth/auth.module.ts`: acrescentar `RegisterAttemptsGuard` em `providers`.
  - `src/auth/auth.controller.ts`: decorar `register` com `@UseGuards(RegisterAttemptsGuard)`. O corpo do método não muda.
  - `src/auth/register-attempts.spec.ts`, `describe('Limite de tentativas de cadastro (HTTP)')`, com a mesma montagem por teste do passo 3 (app novo com relógio controlado, helpers com `X-Forwarded-For`, timeout `30_000`) e a constante `REGISTER_BLOCKED_BODY = { statusCode: 429, message: REGISTER_RATE_LIMIT_MESSAGE, error: 'Too Many Requests' }`:
    - (c) do IP D, 30 chamadas na ordem: 10 × `201` com e-mails `user0@ex.com` a `user9@ex.com`; 10 × `400` (corpo sem `name`); 10 × `409` repetindo `user0@ex.com`; cada uma confere o status. A 31ª, válida com `novo@ex.com`, sai `429` com `toEqual(REGISTER_BLOCKED_BODY)`; `await users.findByEmail('novo@ex.com')` é `null`; o mesmo cadastro do IP E sai `201`; o login de `user1@ex.com` com a senha correta do IP D sai `200`;
    - (d) cadastro: 30 chamadas do IP G com `current` fixo e corpo sem `name` (cada uma `400`, sem `scrypt`); `current += REGISTER_WINDOW_MS - 1` e um cadastro válido com `janela@ex.com` (nunca cadastrado antes) sai `429`; `current += 1` e o mesmo cadastro com `janela@ex.com` sai `201`;
    - um teste de que o `429` não conta: 30 chamadas do IP H com corpo sem `name` (`400`); depois, 5 chamadas extras saem `429`; em `t0 + REGISTER_WINDOW_MS` um cadastro válido com `retorno@ex.com` sai `201`.
  - Rodar `npm test` inteiro e confirmar que `src/auth/auth.controller.spec.ts` e `src/health/health.controller.spec.ts` passam sem mudança (cerca de 25 cadastros no mesmo par TCP, abaixo de 30).
- [ ] 5. Documentar o limite no `README.md` (R10).
  - Tabela `## Endpoints`: na linha de `POST /auth/register`, acrescentar `; 429 muitas tentativas de cadastro do mesmo IP` com o `429` em código; na de `POST /auth/login`, acrescentar `; 429 muitas tentativas de login do mesmo IP`.
  - Seção nova `## Limite de tentativas`, logo depois do parágrafo de regras do cadastro e antes de `## Comandos`, em pt-BR simples:
    - login: 20 falhas (`401`) por IP em 15 minutos; só `401` conta, e `200`, `400` e `429` não contam;
    - cadastro: 30 chamadas por IP em 1 hora, com qualquer resultado (`201`, `400`, `409`); `429` não conta;
    - janela fixa a partir do primeiro evento contado; login e cadastro têm contagens separadas; a resposta é `429` com `error` `"Too Many Requests"` e a `message` de cada rota;
    - regra do IP: o último valor válido de `X-Forwarded-For` ou, sem ele, o endereço do par TCP; `::ffff:a.b.c.d` conta como `a.b.c.d`;
    - os contadores ficam na memória do processo e zeram quando a `api` reinicia;
    - a `api` confia em `X-Forwarded-For` de qualquer chamador porque só o `web` (na rede do stack) e `127.0.0.1` do host a alcançam.

## Riscos
- Passo 2: o `overrideProvider(Clock)` só funciona se `Clock` for provider do `AuthModule`; registrar antes de mudar o `createTestApp`.
- Passo 3: guards rodam antes dos pipes no NestJS; não mover a checagem para interceptor nem para o serviço, senão o `400` passa a vir antes do `429`.
- Passo 3: `HttpException` com string gera corpo sem `error`; usar o objeto completo para o corpo bater com `toEqual`.
- Passo 3: o `InvalidJsonFilter` global só captura `BadRequestException`, então não altera o corpo do `429`; não ampliar o `@Catch` dele.
- Passo 3: chamadas simultâneas podem passar alguns `401` além de 20, porque a falha é registrada depois da resposta do serviço. Aceito pela spec.
- Passos 3 e 4: os testes HTTP fazem dezenas de `scrypt`; sem o timeout de `30_000` o Jest pode estourar os 5 s padrão.
- Passo 4: `auth.controller.spec.ts` faz cerca de 25 cadastros pelo mesmo par TCP num app só; não acrescentar chamadas de cadastro sem `X-Forwarded-For` nesse arquivo.

## Prova
```validate
[1] (test -d node_modules || npm ci --no-audit --no-fund) && npm run typecheck && npm test -- src/auth/client-ip.spec.ts
[1] test -f src/auth/client-ip.ts && test -z "$(grep -rn 'trust proxy' src)" && test -z "$(grep -rnE 'req(uest)?\.ip\b' src)"
[2] (test -d node_modules || npm ci --no-audit --no-fund) && npm run typecheck && npm test -- src/auth/attempt-limiter.spec.ts
[2] grep -q AttemptLimiter src/auth/auth.module.ts && grep -q 'Clock' src/auth/auth.module.ts && grep -q 'overrideProvider(Clock)' src/testing/create-test-app.ts && test -z "$(grep -rn setInterval src/auth)"
[3] (test -d node_modules || npm ci --no-audit --no-fund) && npm run typecheck && npm test -- src/auth/login-attempts.spec.ts src/auth/client-ip.spec.ts
[3] grep -n "Muitas tentativas de login" src/auth/auth.messages.ts && grep -q 'UseGuards(LoginAttemptsGuard)' src/auth/auth.controller.ts
[4] (test -d node_modules || npm ci --no-audit --no-fund) && npm run typecheck && npm test -- src/auth/register-attempts.spec.ts
[4] grep -n "Muitas tentativas de cadastro" src/auth/auth.messages.ts && grep -q 'UseGuards(RegisterAttemptsGuard)' src/auth/auth.controller.ts
[4] grep -q RegisterAttemptsGuard src/auth/auth.controller.ts && git diff --quiet "$(git merge-base HEAD origin/main)" -- src/auth/auth.controller.spec.ts src/health/health.controller.spec.ts package.json package-lock.json compose.yaml src/main.ts && npm test
[5] grep -n '## Limite de tentativas' README.md && grep -E '^\| `POST /auth/register`.*429' README.md && grep -E '^\| `POST /auth/login`.*429' README.md
[5] bash -c 'for w in "20 falhas" "15 minutos" "30 chamadas" "1 hora" "X-Forwarded-For" "memória" "Too Many Requests"; do grep -qF -- "$w" README.md || exit 1; done'
npm ci --no-audit --no-fund && npm run typecheck && npm run build && npm test && test -z "$(grep -rn setInterval src/auth)"
```

Como cada requisito é provado:
- R1: `client-ip.spec.ts` (linha `[1]`) e o bloco (e) de `login-attempts.spec.ts` (linha `[3]`); a segunda linha `[1]` mostra que não há `trust proxy` nem `req.ip`.
- R2: `attempt-limiter.spec.ts` com relógio falso (linha `[2]`) e a linha `[2]` de `grep`, que mostra `Clock` e `AttemptLimiter` no `AuthModule` e o `overrideProvider(Clock)` no `createTestApp`; cada teste HTTP cria o próprio app, com contagem zerada.
- R3: janelas em `attempt-limiter.spec.ts` (linha `[2]`) e os testes (d) das linhas `[3]` e `[4]`; ausência de `setInterval` nas linhas `[2]` e final.
- R4: testes (a) e (b) de `login-attempts.spec.ts` (linha `[3]`).
- R5: teste (c) e o teste de `429` que não conta em `register-attempts.spec.ts` (linha `[4]`).
- R6: `toEqual` com os corpos exatos nas linhas `[3]` e `[4]` e os `grep` das mensagens em `auth.messages.ts`.
- R7: teste (f) com `GET /auth/me` e `GET /health` na linha `[3]`.
- R8: os testes (a) a (f) em `login-attempts.spec.ts` e `register-attempts.spec.ts` (linhas `[3]` e `[4]`).
- R9: a última linha `[4]` exige o guard de cadastro aplicado e `auth.controller.spec.ts`, `health.controller.spec.ts`, `package.json`, `package-lock.json`, `compose.yaml` e `src/main.ts` iguais ao ponto de partida (`git merge-base HEAD origin/main`) e roda `npm test` inteiro.
- R10: as duas linhas `[5]` no `README.md`.

## Histórico
| Data | Autor | Alteração |
| --- | --- | --- |
| 08/12/2026 | agente | Rascunho do plano. |
