# api

API em NestJS (TypeScript) com PostgreSQL: cadastro, login e leitura do usuário atual. O esquema do banco é criado só por migrations do TypeORM, aplicadas automaticamente quando o app sobe.

Ambiente assumido: Linux/WSL2, Node 24 com npm 11, Docker Compose v2.20+.

## Stack

- NestJS 12 sobre Express, TypeScript 6.
- PostgreSQL 17 no serviço `api-db` do `compose.yaml`, com dados no volume nomeado `api-db-data`.
- TypeORM 1 para acesso ao banco e migrations (`synchronize` desligado).
- Senha guardada só como hash `scrypt` (módulo `crypto` do Node), com sal aleatório por usuário.
- Token de acesso JWT (`@nestjs/jwt`) com validade de 1 hora.
- Testes com Jest e supertest, sem banco: o repositório de usuários é trocado por um dublê em memória.

## Variáveis de ambiente

| Variável | Onde | Uso |
| --- | --- | --- |
| `PORT` | app | Porta HTTP do app. Padrão `3000`. |
| `DATABASE_URL` | app | URL de conexão do PostgreSQL. Obrigatória. |
| `JWT_SECRET` | app | Segredo que assina os tokens. Obrigatória. |
| `API_PORT` | compose | Porta publicada em `127.0.0.1`. Padrão `3000`. |
| `API_JWT_SECRET` | compose | Valor de `JWT_SECRET` no container. O padrão serve só para desenvolvimento local. |
| `API_DB_USER`, `API_DB_PASSWORD`, `API_DB_NAME` | compose | Usuário, senha e nome do banco. Padrão `api`. |

Sem `DATABASE_URL` ou `JWT_SECRET`, o app encerra com erro que cita a variável que falta.

## Endpoints

| Método e caminho | Corpo | Respostas |
| --- | --- | --- |
| `GET /health` | nenhum | `200` com `{"status":"ok"}` |
| `POST /auth/register` | `{"name","email","password"}` | `201` com `{"id","name","email"}`; `400` dados inválidos; `409` e-mail já cadastrado |
| `POST /auth/login` | `{"email","password"}` | `200` com `{"accessToken","user"}`; `400` corpo inválido; `401` e-mail ou senha inválidos |
| `GET /auth/me` | cabeçalho `Authorization: Bearer` seguido do `accessToken` | `200` com `{"id","name","email"}`; `401` sem token, token inválido ou expirado |

Regras do cadastro: `name` com 1 a 100 caracteres (sem espaços nas pontas); `email` válido, com até 254 caracteres, gravado em minúsculas; `password` com 8 a 72 caracteres e até 72 bytes. Os erros seguem o padrão do NestJS (`{"statusCode","message","error"}`), com `message` em pt-BR. Não há CORS: só o servidor do `web` chama a API.

## Comandos

```bash
npm ci
npm run typecheck
npm run build
npm test                              # não precisa de PostgreSQL
docker compose up -d --build --wait   # API em http://127.0.0.1:3000; mude a porta com API_PORT
docker compose down -v                # para tudo e apaga o volume do banco
```

## Migrations

O app aplica as migrations pendentes ao iniciar, antes de aceitar requisições. Para criar uma migration nova:

1. `npx typeorm migration:create src/database/migrations/NomeDaMudanca` cria o arquivo com o timestamp no nome.
2. Escreva o SQL em `up` e o inverso em `down`.
3. Importe a classe em `src/database/database.options.ts` e acrescente-a ao array `MIGRATIONS`.
4. Suba de novo com `docker compose up -d --build --wait`. Para aplicar sem subir o app: `npm run build` e depois `DATABASE_URL=postgres://api:api@127.0.0.1:5432/api npm run migration:run` (com o banco acessível nesse endereço), ou `docker compose exec api npm run migration:run` com o stack de pé.
