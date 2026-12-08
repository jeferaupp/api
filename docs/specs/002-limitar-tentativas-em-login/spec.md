STATUS: READY
AREAS: src/auth/*,src/testing/*,README.md

# Limite de tentativas por IP em login e cadastro (429) na api

> Issue #4: Limitar tentativas em login e cadastro (api)

## Resumo
- A `api` passa a recusar com `429` o `POST /auth/login` de um IP depois de 20 falhas (`401`) em 15 minutos e o `POST /auth/register` de um IP depois de 30 chamadas em 1 hora. A janela é fixa.
- O IP contado é o último valor válido de `X-Forwarded-For` ou, sem ele, o par TCP, como define o contrato da feature `api#3`.
- A checagem roda num guard, antes do `ValidationPipe` e do serviço. Assim a recusa vale com senha correta e com e-mail inexistente, e nenhuma conta é criada.
- Os contadores ficam num provider em memória, com relógio injetável, e os testes Jest cobrem o contrato, incluindo o fim da janela.
- O `README.md` documenta o `429`, os limites e a regra do IP.

## Contexto
- Contrato da feature: `feature-spec.md` do job, que é a spec `005-contrato-limitar-tentativas-em` do workspace. Esta spec implementa a parte da `api`: seções "IP do usuário", "Limite de login", "Limite de cadastro" e "Independência". Os testes de ponta a ponta de `tests/integration/api-3/` ficam no workspace e não fazem parte deste repo.
- Rotas: `src/auth/auth.controller.ts` (`AuthController`) expõe `POST /auth/register` (`201`), `POST /auth/login` (`@HttpCode(200)`) e `GET /auth/me` (com `@UseGuards(JwtAuthGuard)`). Os handlers delegam a `AuthService` (`src/auth/auth.service.ts`). O `login` lança `UnauthorizedException(INVALID_CREDENTIALS_MESSAGE)` para senha errada e para e-mail inexistente, e o `register` lança `ConflictException` (`409`).
- Validação: `src/validation.ts` cria o `ValidationPipe` global, aplicado por `configureApp` (`src/app.setup.ts`) no `main.ts` e nos testes. No NestJS, guards rodam antes dos pipes. Por isso uma checagem em guard vem antes da validação do corpo, e os `400` do pipe chegam depois dela.
- O JSON malformado é rejeitado pelo body parser do Express antes de qualquer guard e vira `400` pelo `InvalidJsonFilter` (`src/http/invalid-json.filter.ts`).
- Padrões a reusar:
  - guard: `JwtAuthGuard` (`src/auth/auth.guard.ts`), registrado em `AuthModule` (`src/auth/auth.module.ts`);
  - mensagens em pt-BR: `src/auth/auth.messages.ts`;
  - app de teste sem banco: `createTestApp` (`src/testing/create-test-app.ts`), que importa `AuthModule` e troca o `UsersRepository` pelo `InMemoryUsersRepository`;
  - testes HTTP: `src/auth/auth.controller.spec.ts` (Jest + supertest, helper `expectNoSecrets`).
- Os testes existentes em `auth.controller.spec.ts` usam um único app (`beforeAll`), e todas as chamadas saem do mesmo par TCP do supertest, sem `X-Forwarded-For`. São 14 pontos que chamam `register`/`registerAna`, com `it.each` de 9 e 4 casos, o que soma cerca de 25 chamadas de cadastro no mesmo IP: perto do limite de 30.
- Hoje o app não usa `trust proxy` nem lê `X-Forwarded-For`. O `compose.yaml` publica a porta só em `127.0.0.1`, e na rede do stack só o `web` alcança a `api`.
- Não há `AGENTS.md` neste repo. A doc do repo é o `README.md`, com a tabela `## Endpoints`.

## Requisitos
- R1: O IP do cliente é resolvido assim:
  - com `X-Forwarded-For`, usa o último endereço da lista (o mais à direita, sem espaços nas pontas), se `net.isIP` o aceitar como IPv4 ou IPv6;
  - sem o cabeçalho, ou com o último valor inválido, usa o endereço do par TCP (`socket.remoteAddress`);
  - `::ffff:a.b.c.d` vira `a.b.c.d`;
  - não se usa `req.ip` nem `trust proxy` do Express.
- R2: Os contadores ficam num provider injetável do `AuthModule`, não em variável de módulo, para que cada app (e cada `createTestApp()`) comece zerado. O provider usa uma fonte de tempo injetável (por exemplo, um provider de `now()` em ms) que os testes podem substituir sem esperar de verdade. Login e cadastro têm contagens separadas.
- R3: Janela fixa por IP e por endpoint:
  - a janela começa no primeiro evento contado e dura 15 minutos (login) ou 1 hora (cadastro);
  - quando o tempo decorrido desde o início é maior ou igual à duração, a contagem volta a zero;
  - as entradas vencidas são descartadas no acesso, sem `setInterval`.
- R4: Limite de login:
  - um guard em `POST /auth/login` recusa com `429` quando o IP já tem 20 falhas na janela atual. A recusa vem antes da validação do corpo e das credenciais;
  - só a resposta `401` de credenciais inválidas conta como falha. `200`, `400` e `429` não contam, e o login com sucesso não zera a contagem.
- R5: Limite de cadastro:
  - um guard em `POST /auth/register` recusa com `429` quando o IP já tem 30 chamadas na janela atual. A recusa vem antes da validação, e nenhum usuário é criado;
  - quando o guard deixa a chamada passar, ela conta, qualquer que seja o resultado (`201`, `400` do `ValidationPipe`, `409`). Respostas `429` não contam.
- R6: Corpos exatos do `429`, sem `accessToken` e sem cabeçalhos ou campos extras no corpo:
  - login: `{"statusCode": 429, "message": "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.", "error": "Too Many Requests"}`;
  - cadastro: `{"statusCode": 429, "message": "Muitas tentativas de cadastro. Aguarde e tente novamente mais tarde.", "error": "Too Many Requests"}`;
  - as duas mensagens ficam em `src/auth/auth.messages.ts`, e o bloqueio de login responde igual para e-mail cadastrado ou não.
- R7: `GET /auth/me`, `GET /health` e as demais rotas não têm limite e continuam respondendo normalmente para um IP bloqueado.
- R8: Novos testes Jest em `src/auth/` (supertest sobre `createTestApp`), cada um com IPs próprios via `X-Forwarded-For`, cobrem:
  - (a) a sequência de login: 20 × `401` com senha errada, depois `429` com a senha correta e corpo exato de R6, sem `accessToken`. Em seguida, o login com e-mail inexistente do mesmo IP recebe status e corpo idênticos, e o login de outro IP recebe `200`;
  - (b) 19 × `401`, 5 × `200`, 3 × `400`, 1 × `401` e então `429` com a senha correta;
  - (c) a sequência de cadastro: 30 chamadas com `201`, `400` e `409` misturados, depois a 31ª válida com e-mail novo recebe `429` com o corpo exato de R6. O repositório em memória não tem esse e-mail, o mesmo cadastro de outro IP recebe `201`, e o login com senha correta do IP bloqueado no cadastro recebe `200`;
  - (d) fim da janela com o relógio controlado: o login continua bloqueado em 15 min − 1 ms e é aceito em 15 min, e o cadastro continua bloqueado em 1 h − 1 ms e é aceito em 1 h;
  - (e) resolução do IP: o último valor de uma lista em `X-Forwarded-For` é o contado, um último valor inválido cai no par TCP, e `::ffff:10.1.2.3` e `10.1.2.3` dividem a mesma contagem;
  - (f) `GET /auth/me` com token válido responde `200` para um IP bloqueado no login.
- R9: Os testes existentes (`src/auth/auth.controller.spec.ts`, `src/health/health.controller.spec.ts` e os demais) continuam passando sem mudar o que verificam.
- R10: `README.md` atualizado:
  - na tabela `## Endpoints`, o `429` nas linhas de `POST /auth/register` e `POST /auth/login`;
  - uma seção nova, `## Limite de tentativas`, com:
    - os limites (20 falhas `401` por IP em 15 minutos; 30 chamadas por IP em 1 hora; janela fixa a partir do primeiro evento contado; contagens separadas);
    - a regra do IP (último `X-Forwarded-For` válido ou par TCP);
    - que os contadores ficam na memória do processo e zeram ao reiniciar;
    - que a `api` confia em `X-Forwarded-For` de qualquer chamador porque só o `web` e `127.0.0.1` a alcançam.

## Critérios de aceite
1. (R4, R6, R8a) `npm test -- auth` passa. O teste de (a) mostra 20 respostas `401` de um IP e a 21ª, com senha correta, com `429` e `toEqual` no corpo de login de R6. O e-mail inexistente recebe um corpo igual, e outro IP recebe `200`.
2. (R4, R8b) O teste de (b) passa e mostra que `200` e `400` não contam: depois de 19 × `401`, 5 × `200` e 3 × `400`, o próximo `401` ainda sai `401`, e só o seguinte sai `429`.
3. (R5, R6, R8c) O teste de (c) passa e mostra a 31ª chamada de cadastro com `429` e `toEqual` no corpo de cadastro. O e-mail não existe no `InMemoryUsersRepository`, outro IP cadastra com `201`, e o login do IP bloqueado sai `200`.
4. (R2, R3, R8d) O teste de (d) passa sem esperar tempo real: troca a fonte de tempo do provider e mostra bloqueio em duração − 1 ms e aceitação na duração exata, para login e para cadastro. `grep -rn "setInterval" src/auth` não encontra nada.
5. (R1, R8e) O teste de (e) passa e mostra o último valor da lista sendo contado, o valor inválido caindo no par TCP e a normalização de `::ffff:`. `grep -rn "trust proxy\|req\.ip\b" src` não encontra nada.
6. (R7, R8f) O teste de (f) passa: `GET /auth/me` responde `200` para um IP bloqueado no login.
7. (R6) `grep -n "Muitas tentativas de login" src/auth/auth.messages.ts` e `grep -n "Muitas tentativas de cadastro" src/auth/auth.messages.ts` encontram as duas mensagens.
8. (R2) A leitura mostra os contadores num provider registrado em `AuthModule`, sem `Map` ou objeto de contagem no escopo do módulo.
9. (R9) `npm test` passa com todos os testes existentes, sem asserções removidas ou afrouxadas em `auth.controller.spec.ts`.
10. (R10) `grep -n "429" README.md` encontra as linhas de login e cadastro na tabela de endpoints. `grep -n "## Limite de tentativas" README.md` encontra a seção nova, que cita 20 falhas em 15 minutos, 30 chamadas em 1 hora, `X-Forwarded-For` e a contagem em memória.

## Fora de escopo
- Os testes de ponta a ponta de `tests/integration/api-3/` (workspace) e qualquer mudança no `web`.
- Contagem por e-mail ou por conta, CAPTCHA, bloqueio permanente, aviso por e-mail, limite em `GET /auth/me` e em outras rotas, firewall ou WAF, proxy reverso, cabeçalho `Retry-After`, janela ou limites configuráveis por variável de ambiente e contadores persistidos (banco ou Redis).
- Mudanças em `package.json`/`package-lock.json` (nenhuma dependência nova), em `compose.yaml` e em `src/main.ts`.

## Premissas
- **Sem `@nestjs/throttler`.** Ele conta toda requisição e tem rastreador próprio, o que não bate com "só `401` conta" nem com a regra do IP do contrato. Um guard com um provider próprio é pequeno e não exige dependência nova.
- **Guard para a checagem, contagem do cadastro na entrada.** Guards rodam antes do `ValidationPipe`, então a contagem do cadastro feita no guard inclui os `400` de validação. Contar no serviço perderia esses `400`.
- **Contagem do `401` de login onde ele é produzido ou capturado**, por exemplo num interceptor ou no próprio fluxo do serviço ou controller. A forma fica com o plano. O guard não vê o resultado.
- **JSON malformado** é rejeitado pelo body parser antes de qualquer guard. Um IP bloqueado que manda JSON quebrado recebe `400`, não `429`, e esse `400` não conta no cadastro. É inofensivo, porque não testa credencial nem cria conta. Tratar isso exigiria desligar o body parser do Nest, o que é desproporcional.
- **Fronteira da janela:** com o tempo decorrido maior ou igual à duração, a janela vence. Isso torna o critério 4 da issue verificável no ms exato.
- **Concorrência:** chamadas simultâneas de login podem passar alguns `401` além de 20 antes do bloqueio, já que a falha é registrada depois da resposta. O cadastro conta na entrada e não tem esse efeito. Aceito para uma instância única em memória.
- **Testes existentes:** o `auth.controller.spec.ts` faz cerca de 25 cadastros pelo mesmo par TCP num único app. Os testes novos usam IPs próprios via `X-Forwarded-For` ou um app próprio, para não somar contagem à desse arquivo.
- **Confiança em `X-Forwarded-For`** de qualquer chamador, como decide o contrato: a porta só é publicada em `127.0.0.1`, e na rede do stack só o `web` alcança a `api`.
