# Plan: API NestJS com PostgreSQL, migrations, cadastro e login
De: `refine.md`, `feature-spec.md` e `spec.md` (issue #1 da `api`).
Alvo: `api` (jeferaupp/api), branch `factory/api-1-inicializa-o-do-projeto`.

Ambiente assumido: Linux/WSL2, Node 24.18 (npm 11), Docker Compose v2.20+ (testado com v5.3), acesso ao registry do npm.

Todo o código abaixo foi montado e executado num protótipo antes de escrever este plano: `npm run typecheck`, `npm run build`, `npm test` (27 testes) e `docker compose up -d --build --wait` passaram com exatamente estes arquivos e versões. Copie o conteúdo dos blocos de código como está; não troque versões, não rode `nest new` nem outro gerador de projeto, não crie arquivos de lint ou formatação.

Regras gerais para o builder:
- Todos os comandos rodam na raiz do repositório (o worktree).
- Ao final de cada passo, rode as linhas `[N]` do bloco `validate` daquele passo e faça um commit só daquele passo.
- As linhas com `docker compose` constroem a imagem (dois `npm ci`) e podem levar alguns minutos: rode-as com timeout de 10 minutos. Escreva os arquivos com a ferramenta de escrita de arquivos, não com heredoc no shell.
- Nest 12 é distribuído só como ESM. Por isso o script `test` usa `node --experimental-vm-modules` e o `tsconfig.json` usa `isolatedModules: true`. O aviso `ExperimentalWarning: VM Modules` no `npm test` é esperado.
- Interface TypeScript usada como tipo de parâmetro em método decorado (ex.: `@Req() request: AuthenticatedRequest`) precisa vir de `import type`, senão o `tsc` acusa TS1272. Os arquivos abaixo já fazem isso.

## Arquivos que mudam
- `app.py` (removido)
- `tests/test_app.py` (removido)
- `.gitignore`
- `.dockerignore`
- `Dockerfile`
- `compose.yaml`
- `.github/workflows/checks.yml`
- `README.md`
- `package.json` (novo)
- `package-lock.json` (novo)
- `tsconfig.json` (novo)
- `tsconfig.build.json` (novo)
- `nest-cli.json` (novo)
- `src/main.ts` (novo)
- `src/app.module.ts` (novo)
- `src/validation.ts` (novo)
- `src/app.setup.ts` (novo)
- `src/http/invalid-json.filter.ts` (novo)
- `src/config/env.ts` (novo)
- `src/config/env.spec.ts` (novo)
- `src/health/health.controller.ts` (novo)
- `src/health/health.module.ts` (novo)
- `src/health/health.controller.spec.ts` (novo)
- `src/users/user.entity.ts` (novo)
- `src/users/users.repository.ts` (novo)
- `src/users/typeorm-users.repository.ts` (novo)
- `src/users/typeorm-users.repository.spec.ts` (novo)
- `src/users/in-memory-users.repository.ts` (novo)
- `src/users/users.module.ts` (novo)
- `src/database/database.options.ts` (novo)
- `src/database/database.options.spec.ts` (novo)
- `src/database/database.module.ts` (novo)
- `src/database/data-source.ts` (novo)
- `src/database/migrations/1796601600000-CreateUsersTable.ts` (novo)
- `src/auth/password.ts` (novo)
- `src/auth/password.spec.ts` (novo)
- `src/auth/max-utf8-bytes.decorator.ts` (novo)
- `src/auth/auth.messages.ts` (novo)
- `src/auth/auth.types.ts` (novo)
- `src/auth/dto/transforms.ts` (novo)
- `src/auth/dto/register.dto.ts` (novo)
- `src/auth/dto/login.dto.ts` (novo)
- `src/auth/auth.service.ts` (novo)
- `src/auth/auth.guard.ts` (novo)
- `src/auth/auth.controller.ts` (novo)
- `src/auth/auth.module.ts` (novo)
- `src/auth/auth.controller.spec.ts` (novo)
- `src/testing/create-test-app.ts` (novo)

## Ordem do trabalho
- [ ] 1. Trocar o app Python pelo esqueleto NestJS com `/health`, checagem de ambiente, Dockerfile e CI em Node (R1, R2, R3, R4, R5, R14, R15, R17).
  - Remover os arquivos Python: `git rm app.py tests/test_app.py`. A pasta `tests/` deixa de existir. Não criar pasta `test/`.
  - Substituir `.gitignore` inteiro por:

    ```gitignore
    node_modules/
    dist/
    .env
    ```

  - Criar `package.json` (sem o script `migration:run`, que entra no passo 2):

    ```json
    {
      "name": "api",
      "version": "0.1.0",
      "private": true,
      "description": "API NestJS com PostgreSQL: cadastro, login e usuário atual.",
      "license": "UNLICENSED",
      "engines": {
        "node": ">=24"
      },
      "scripts": {
        "build": "nest build",
        "start": "node dist/main",
        "test": "node --experimental-vm-modules node_modules/jest/bin/jest.js",
        "typecheck": "tsc --noEmit"
      },
      "dependencies": {
        "@nestjs/common": "12.6.3",
        "@nestjs/core": "12.6.3",
        "@nestjs/jwt": "12.0.5",
        "@nestjs/platform-express": "12.6.3",
        "@nestjs/typeorm": "12.0.3",
        "class-transformer": "0.5.1",
        "class-validator": "0.15.1",
        "pg": "8.23.1",
        "reflect-metadata": "0.2.2",
        "rxjs": "7.8.2",
        "typeorm": "1.1.4"
      },
      "devDependencies": {
        "@nestjs/cli": "12.0.15",
        "@nestjs/testing": "12.6.3",
        "@types/jest": "30.0.0",
        "@types/node": "24.19.4",
        "@types/supertest": "7.2.1",
        "jest": "30.5.2",
        "supertest": "7.3.2",
        "ts-jest": "29.4.15",
        "typescript": "6.0.3"
      },
      "jest": {
        "moduleFileExtensions": [
          "js",
          "json",
          "ts"
        ],
        "rootDir": "src",
        "testRegex": ".*\\.spec\\.ts$",
        "transform": {
          "^.+\\.ts$": "ts-jest"
        },
        "testEnvironment": "node"
      }
    }
    ```

  - Gerar o lock com `npm install --no-audit --no-fund` (cria `package-lock.json` e `node_modules/`). Não editar o lock à mão. Os avisos `allow-scripts` sobre `@parcel/watcher` e `deprecated glob` são esperados e inofensivos.
  - Criar `tsconfig.json`:

    ```json
    {
      "compilerOptions": {
        "module": "nodenext",
        "moduleResolution": "nodenext",
        "target": "es2023",
        "lib": ["es2023"],
        "types": ["node", "jest"],
        "rootDir": "src",
        "outDir": "dist",
        "strict": true,
        "esModuleInterop": true,
        "isolatedModules": true,
        "experimentalDecorators": true,
        "emitDecoratorMetadata": true,
        "strictPropertyInitialization": false,
        "skipLibCheck": true,
        "sourceMap": true,
        "declaration": false,
        "removeComments": true,
        "incremental": false
      },
      "include": ["src/**/*.ts"]
    }
    ```

  - Criar `tsconfig.build.json` (o build não leva testes nem o apoio de testes de `src/testing`):

    ```json
    {
      "extends": "./tsconfig.json",
      "exclude": ["node_modules", "dist", "src/**/*.spec.ts", "src/testing"]
    }
    ```

  - Criar `nest-cli.json`:

    ```json
    {
      "$schema": "https://json.schemastore.org/nest-cli",
      "collection": "@nestjs/schematics",
      "sourceRoot": "src",
      "compilerOptions": {
        "deleteOutDir": true
      }
    }
    ```

  - Criar `src/config/env.ts`:

    ```ts
    // Variáveis obrigatórias: o app não sobe sem elas (R5).
    export const REQUIRED_ENV = ['DATABASE_URL', 'JWT_SECRET'] as const;

    export function missingEnv(env: NodeJS.ProcessEnv = process.env): string[] {
      return REQUIRED_ENV.filter((name) => !env[name]?.trim());
    }
    ```

  - Criar `src/config/env.spec.ts`:

    ```ts
    import { missingEnv } from './env';

    describe('missingEnv', () => {
      it('não acusa nada quando as duas variáveis existem', () => {
        expect(missingEnv({ DATABASE_URL: 'postgres://x', JWT_SECRET: 's' })).toEqual([]);
      });

      it('acusa variável ausente', () => {
        expect(missingEnv({ DATABASE_URL: 'postgres://x' })).toEqual(['JWT_SECRET']);
      });

      it('acusa variável vazia ou só com espaços', () => {
        expect(missingEnv({ DATABASE_URL: '', JWT_SECRET: '  ' })).toEqual(['DATABASE_URL', 'JWT_SECRET']);
      });
    });
    ```

  - Criar `src/validation.ts`:

    ```ts
    import { ValidationPipe } from '@nestjs/common';

    // O mesmo pipe vale para o main.ts e para os testes HTTP (R7, R14).
    export function createValidationPipe(): ValidationPipe {
      return new ValidationPipe({ whitelist: true, transform: true });
    }
    ```

  - Criar `src/app.setup.ts` (versão do passo 1; o passo 4 acrescenta o filtro de JSON malformado):

    ```ts
    import { INestApplication } from '@nestjs/common';
    import { createValidationPipe } from './validation';

    // Configuração HTTP comum ao main.ts e aos testes: o mesmo pipe de validação (R7, R14).
    export function configureApp(app: INestApplication): void {
      app.useGlobalPipes(createValidationPipe());
    }
    ```

  - Criar `src/health/health.controller.ts`:

    ```ts
    import { Controller, Get } from '@nestjs/common';

    @Controller()
    export class HealthController {
      @Get('health')
      health(): { status: string } {
        return { status: 'ok' };
      }
    }
    ```

  - Criar `src/health/health.module.ts`:

    ```ts
    import { Module } from '@nestjs/common';
    import { HealthController } from './health.controller';

    @Module({ controllers: [HealthController] })
    export class HealthModule {}
    ```

  - Criar `src/health/health.controller.spec.ts`:

    ```ts
    import { INestApplication } from '@nestjs/common';
    import { Test } from '@nestjs/testing';
    import request from 'supertest';
    import { configureApp } from '../app.setup';
    import { HealthModule } from './health.module';

    describe('GET /health', () => {
      let app: INestApplication;

      beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [HealthModule] }).compile();
        app = moduleRef.createNestApplication();
        configureApp(app);
        await app.init();
      });

      afterAll(async () => {
        await app.close();
      });

      it('devolve 200 com status ok', async () => {
        const response = await request(app.getHttpServer()).get('/health');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({ status: 'ok' });
      });
    });
    ```

  - Criar `src/app.module.ts` (versão do passo 1; muda nos passos 2 e 4):

    ```ts
    import { Module } from '@nestjs/common';
    import { HealthModule } from './health/health.module';

    @Module({ imports: [HealthModule] })
    export class AppModule {}
    ```

  - Criar `src/main.ts` (versão final; sem prefixo global e sem `enableCors`):

    ```ts
    import 'reflect-metadata';
    import { NestFactory } from '@nestjs/core';
    import { AppModule } from './app.module';
    import { configureApp } from './app.setup';
    import { missingEnv } from './config/env';

    async function bootstrap(): Promise<void> {
      const missing = missingEnv();
      if (missing.length > 0) {
        for (const name of missing) {
          console.error(`Erro: a variável de ambiente ${name} é obrigatória e está ausente ou vazia.`);
        }
        process.exit(1);
      }
      const app = await NestFactory.create(AppModule);
      configureApp(app);
      app.enableShutdownHooks();
      await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
    }

    void bootstrap();
    ```

  - Substituir `Dockerfile` inteiro por:

    ```dockerfile
    # Estágio 1: instala tudo e compila o TypeScript para dist/.
    FROM node:24-alpine AS build
    WORKDIR /app
    COPY package.json package-lock.json ./
    RUN npm ci --no-audit --no-fund
    COPY tsconfig.json tsconfig.build.json nest-cli.json ./
    COPY src ./src
    RUN npm run build

    # Estágio 2: só dependências de produção e dist/, sem root.
    FROM node:24-alpine
    ENV NODE_ENV=production
    WORKDIR /app
    COPY package.json package-lock.json ./
    RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
    COPY --from=build /app/dist ./dist
    USER node
    EXPOSE 3000
    CMD ["node", "dist/main"]
    ```

  - Substituir `.dockerignore` inteiro por:

    ```text
    # Contexto mínimo: só o que o build precisa.
    *
    !package.json
    !package-lock.json
    !tsconfig.json
    !tsconfig.build.json
    !nest-cli.json
    !src/
    src/**/*.spec.ts
    ```

  - Substituir `.github/workflows/checks.yml` inteiro por (mesmos gatilhos e `permissions`; `actions/setup-node@v7` é a major atual, v7.2.0):

    ```yaml
    name: checks

    on:
      pull_request:
      push:
        branches: [main]

    permissions:
      contents: read

    jobs:
      checks:
        runs-on: ubuntu-latest
        steps:
          - uses: actions/checkout@v7
          - uses: actions/setup-node@v7
            with:
              node-version: '24'
              cache: npm
          - run: npm ci
          - run: npm run typecheck
          - run: npm run build
          - run: npm test
          - run: docker compose config -q
    ```

  - Não mexer em `compose.yaml` neste passo: ele ainda aponta para o app Python e é trocado no passo 2 (ver Riscos).
  - Rodar as linhas `[1]` e commitar.
- [ ] 2. Adicionar PostgreSQL, TypeORM com a migration inicial, o repositório de usuários e o `compose.yaml` com `api` e `api-db` (R1, R2, R6, R8, R16).
  - Em `package.json`, dentro de `scripts`, acrescentar depois de `"typecheck": "tsc --noEmit"` (com vírgula no fim da linha anterior):

    ```json
    "migration:run": "typeorm migration:run -d dist/database/data-source.js"
    ```

    Não rodar `npm install` de novo: o lock não muda.
  - Criar `src/users/user.entity.ts`:

    ```ts
    import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

    // Mapeia a tabela criada pela migration; o esquema nunca vem daqui (synchronize: false).
    @Entity({ name: 'users' })
    export class UserEntity {
      @PrimaryGeneratedColumn('uuid')
      id: string;

      @Column({ type: 'varchar', length: 100 })
      name: string;

      @Index('users_email_unique', { unique: true })
      @Column({ type: 'varchar', length: 254 })
      email: string;

      @Column({ name: 'password_hash', type: 'text' })
      passwordHash: string;

      @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
      createdAt: Date;
    }
    ```

  - Criar `src/users/users.repository.ts`:

    ```ts
    export interface StoredUser {
      id: string;
      name: string;
      email: string;
      passwordHash: string;
    }

    export interface NewUser {
      name: string;
      email: string;
      passwordHash: string;
    }

    // Lançado quando o e-mail já existe, inclusive pela violação do índice único (23505).
    export class EmailTakenError extends Error {
      constructor() {
        super('E-mail já cadastrado');
        this.name = 'EmailTakenError';
      }
    }

    // Porta de acesso aos usuários: o TypeORM no app, um dublê em memória nos testes.
    export abstract class UsersRepository {
      abstract findByEmail(email: string): Promise<StoredUser | null>;
      abstract findById(id: string): Promise<StoredUser | null>;
      abstract create(user: NewUser): Promise<StoredUser>;
    }
    ```

  - Criar `src/users/typeorm-users.repository.ts`:

    ```ts
    import { Injectable } from '@nestjs/common';
    import { DataSource, QueryFailedError, Repository } from 'typeorm';
    import { UserEntity } from './user.entity';
    import { EmailTakenError, NewUser, StoredUser, UsersRepository } from './users.repository';

    const UNIQUE_VIOLATION = '23505';

    @Injectable()
    export class TypeOrmUsersRepository extends UsersRepository {
      private readonly repository: Repository<UserEntity>;

      constructor(dataSource: DataSource) {
        super();
        this.repository = dataSource.getRepository(UserEntity);
      }

      findByEmail(email: string): Promise<StoredUser | null> {
        return this.repository.findOneBy({ email });
      }

      findById(id: string): Promise<StoredUser | null> {
        return this.repository.findOneBy({ id });
      }

      async create(user: NewUser): Promise<StoredUser> {
        try {
          return await this.repository.save(this.repository.create(user));
        } catch (error) {
          if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
            throw new EmailTakenError();
          }
          throw error;
        }
      }
    }
    ```

  - Criar `src/users/typeorm-users.repository.spec.ts`:

    ```ts
    import { DataSource, QueryFailedError } from 'typeorm';
    import { TypeOrmUsersRepository } from './typeorm-users.repository';
    import { EmailTakenError } from './users.repository';

    function repositoryThatFailsWith(error: Error): TypeOrmUsersRepository {
      const fakeRepository = {
        create: (value: object) => value,
        save: async () => {
          throw error;
        },
      };
      const fakeDataSource = { getRepository: () => fakeRepository } as unknown as DataSource;
      return new TypeOrmUsersRepository(fakeDataSource);
    }

    const newUser = { name: 'Ana', email: 'ana@ex.com', passwordHash: 'hash' };

    describe('TypeOrmUsersRepository.create', () => {
      it('converte a violação do índice único (23505) em EmailTakenError', async () => {
        const driverError = Object.assign(new Error('duplicate key'), { code: '23505' });
        const repository = repositoryThatFailsWith(new QueryFailedError('INSERT', [], driverError));
        await expect(repository.create(newUser)).rejects.toBeInstanceOf(EmailTakenError);
      });

      it('repassa outros erros do banco', async () => {
        const driverError = Object.assign(new Error('other'), { code: '08006' });
        const failure = new QueryFailedError('INSERT', [], driverError);
        const repository = repositoryThatFailsWith(failure);
        await expect(repository.create(newUser)).rejects.toBe(failure);
      });
    });
    ```

  - Criar `src/users/in-memory-users.repository.ts` (dublê dos testes; usado no passo 4):

    ```ts
    import { randomUUID } from 'node:crypto';
    import { EmailTakenError, NewUser, StoredUser, UsersRepository } from './users.repository';

    // Dublê usado nos testes: guarda os usuários num Map, sem PostgreSQL.
    export class InMemoryUsersRepository extends UsersRepository {
      readonly users = new Map<string, StoredUser>();

      async findByEmail(email: string): Promise<StoredUser | null> {
        return [...this.users.values()].find((user) => user.email === email) ?? null;
      }

      async findById(id: string): Promise<StoredUser | null> {
        return this.users.get(id) ?? null;
      }

      async create(user: NewUser): Promise<StoredUser> {
        if (await this.findByEmail(user.email)) {
          throw new EmailTakenError();
        }
        const stored = { id: randomUUID(), ...user };
        this.users.set(stored.id, stored);
        return stored;
      }
    }
    ```

  - Criar `src/users/users.module.ts`. O módulo não importa `TypeOrmModule.forFeature`: assim os testes trocam `UsersRepository` por `overrideProvider` sem precisar de `DataSource`.

    ```ts
    import { Module } from '@nestjs/common';
    import { TypeOrmUsersRepository } from './typeorm-users.repository';
    import { UsersRepository } from './users.repository';

    @Module({
      providers: [{ provide: UsersRepository, useClass: TypeOrmUsersRepository }],
      exports: [UsersRepository],
    })
    export class UsersModule {}
    ```

  - Criar `src/database/migrations/1796601600000-CreateUsersTable.ts`:

    ```ts
    import { MigrationInterface, QueryRunner } from 'typeorm';

    export class CreateUsersTable1796601600000 implements MigrationInterface {
      name = 'CreateUsersTable1796601600000';

      async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
          CREATE TABLE "users" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "name" varchar(100) NOT NULL,
            "email" varchar(254) NOT NULL,
            "password_hash" text NOT NULL,
            "created_at" timestamptz NOT NULL DEFAULT now(),
            CONSTRAINT "users_pkey" PRIMARY KEY ("id")
          )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX "users_email_unique" ON "users" ("email")`);
      }

      async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "users_email_unique"`);
        await queryRunner.query(`DROP TABLE "users"`);
      }
    }
    ```

  - Criar `src/database/database.options.ts`:

    ```ts
    import { DataSourceOptions } from 'typeorm';
    import { UserEntity } from '../users/user.entity';
    import { CreateUsersTable1796601600000 } from './migrations/1796601600000-CreateUsersTable';

    // Migrations listadas uma a uma: valem igual no Jest (ts) e no dist (js).
    export const MIGRATIONS = [CreateUsersTable1796601600000];

    export function buildDataSourceOptions(url: string): DataSourceOptions {
      return {
        type: 'postgres',
        url,
        entities: [UserEntity],
        migrations: MIGRATIONS,
        synchronize: false,
      };
    }
    ```

  - Criar `src/database/database.options.spec.ts`:

    ```ts
    import { buildDataSourceOptions, MIGRATIONS } from './database.options';
    import { CreateUsersTable1796601600000 } from './migrations/1796601600000-CreateUsersTable';

    describe('buildDataSourceOptions', () => {
      it('usa PostgreSQL, a URL recebida, as migrations e synchronize: false', () => {
        const options = buildDataSourceOptions('postgres://api:api@api-db:5432/api');
        expect(options).toMatchObject({
          type: 'postgres',
          url: 'postgres://api:api@api-db:5432/api',
          synchronize: false,
        });
        expect(options.migrations).toBe(MIGRATIONS);
        expect(MIGRATIONS).toContain(CreateUsersTable1796601600000);
      });
    });
    ```

  - Criar `src/database/data-source.ts` (só o CLI do TypeORM importa este arquivo):

    ```ts
    import { DataSource } from 'typeorm';
    import { buildDataSourceOptions } from './database.options';

    // Usado só pelo CLI do TypeORM: npm run migration:run (depois de npm run build).
    export default new DataSource(buildDataSourceOptions(process.env.DATABASE_URL ?? ''));
    ```

  - Criar `src/database/database.module.ts`:

    ```ts
    import { Module } from '@nestjs/common';
    import { TypeOrmModule } from '@nestjs/typeorm';
    import { buildDataSourceOptions } from './database.options';

    @Module({
      imports: [
        TypeOrmModule.forRootAsync({
          useFactory: () => ({
            ...buildDataSourceOptions(process.env.DATABASE_URL ?? ''),
            // Aplica as migrations pendentes antes de o app aceitar requisições (R6).
            migrationsRun: true,
          }),
        }),
      ],
    })
    export class DatabaseModule {}
    ```

  - Substituir `src/app.module.ts` por:

    ```ts
    import { Module } from '@nestjs/common';
    import { DatabaseModule } from './database/database.module';
    import { HealthModule } from './health/health.module';
    import { UsersModule } from './users/users.module';

    @Module({ imports: [DatabaseModule, HealthModule, UsersModule] })
    export class AppModule {}
    ```

  - Substituir `compose.yaml` inteiro pelo bloco abaixo. O arquivo não pode conter a palavra `container_name`, nem em comentário (o critério 5 da spec faz `grep`). Em `pg_isready`, o `$$` é proposital: escapa o `$` para o Compose e deixa o shell do container expandir.

    ```yaml
    # Nenhum serviço fixa nome de container: o nome do projeto (-p) isola execuções simultâneas.
    # O prefixo api- no banco e no volume evita colisão com o compose do web no mesmo projeto.
    services:
      api:
        build: .
        # Repassa o SIGTERM ao Node: sem isso cada parada espera 10 s.
        init: true
        ports:
          - "127.0.0.1:${API_PORT:-3000}:3000"
        environment:
          DATABASE_URL: postgres://${API_DB_USER:-api}:${API_DB_PASSWORD:-api}@api-db:5432/${API_DB_NAME:-api}
          # Valor só para desenvolvimento local; em outro ambiente defina API_JWT_SECRET.
          JWT_SECRET: ${API_JWT_SECRET:-dev-only-jwt-secret-change-me}
        depends_on:
          api-db:
            condition: service_healthy
        healthcheck:
          test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
          interval: 2s
          timeout: 3s
          retries: 30
      api-db:
        image: postgres:17-alpine
        environment:
          POSTGRES_USER: ${API_DB_USER:-api}
          POSTGRES_PASSWORD: ${API_DB_PASSWORD:-api}
          POSTGRES_DB: ${API_DB_NAME:-api}
        volumes:
          - api-db-data:/var/lib/postgresql/data
        healthcheck:
          test: ["CMD-SHELL", "pg_isready -U \"$${POSTGRES_USER}\" -d \"$${POSTGRES_DB}\""]
          interval: 2s
          timeout: 3s
          retries: 30

    volumes:
      api-db-data:
    ```

  - Rodar as linhas `[2]` (a última sobe o stack com Docker no projeto `apiplan`, porta 5300, e derruba com `down -v` ao sair) e commitar.
- [ ] 3. Criar o hash de senha com `scrypt`, as mensagens em pt-BR e os DTOs com validação de cadastro e login (R7, R9, R13).
  - Criar `src/auth/password.ts`. Formato gravado: `scrypt$` + sal em hex + `$` + chave em hex; sal de 16 bytes aleatório por senha; chave de 64 bytes.

    ```ts
    import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

    const KEY_LENGTH = 64;
    const SALT_BYTES = 16;

    function derive(password: string, salt: Buffer): Promise<Buffer> {
      return new Promise((resolve, reject) => {
        scrypt(password, salt, KEY_LENGTH, (error, key) => (error ? reject(error) : resolve(key)));
      });
    }

    // Formato gravado: scrypt$salHex$hashHex, com sal aleatório por senha (R9).
    export async function hashPassword(password: string): Promise<string> {
      const salt = randomBytes(SALT_BYTES);
      const key = await derive(password, salt);
      return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
    }

    export async function verifyPassword(password: string, stored: string): Promise<boolean> {
      const [scheme, saltHex, keyHex] = stored.split('$');
      if (scheme !== 'scrypt' || !saltHex || !keyHex) {
        return false;
      }
      const expected = Buffer.from(keyHex, 'hex');
      const actual = await derive(password, Buffer.from(saltHex, 'hex'));
      return expected.length === actual.length && timingSafeEqual(expected, actual);
    }
    ```

  - Criar `src/auth/password.spec.ts`:

    ```ts
    import { hashPassword, verifyPassword } from './password';

    describe('hashPassword e verifyPassword', () => {
      it('gera hash diferente da senha e com sal aleatório', async () => {
        const first = await hashPassword('segredo123');
        const second = await hashPassword('segredo123');
        expect(first).not.toContain('segredo123');
        expect(first.startsWith('scrypt$')).toBe(true);
        expect(first).not.toBe(second);
      });

      it('aceita a senha certa e recusa a errada', async () => {
        const stored = await hashPassword('segredo123');
        await expect(verifyPassword('segredo123', stored)).resolves.toBe(true);
        await expect(verifyPassword('outra-senha', stored)).resolves.toBe(false);
      });

      it('recusa hash em formato desconhecido', async () => {
        await expect(verifyPassword('segredo123', 'texto-qualquer')).resolves.toBe(false);
      });
    });
    ```

  - Criar `src/auth/max-utf8-bytes.decorator.ts` (usa `Buffer.byteLength`, não o `IsByteLength` do class-validator, que lança erro com surrogate solto):

    ```ts
    import { ValidateBy, ValidationOptions } from 'class-validator';

    // Limite em bytes UTF-8 (R7): "ç" ou um emoji ocupam mais de um byte.
    export function MaxUtf8Bytes(max: number, options?: ValidationOptions): PropertyDecorator {
      return ValidateBy(
        {
          name: 'maxUtf8Bytes',
          constraints: [max],
          validator: {
            validate: (value: unknown) => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= max,
          },
        },
        options,
      );
    }
    ```

  - Criar `src/auth/auth.messages.ts`:

    ```ts
    // Mensagens em pt-BR: o web mostra o campo message na tela (R13).
    export const EMAIL_TAKEN_MESSAGE = 'Este e-mail já está cadastrado.';
    export const INVALID_CREDENTIALS_MESSAGE = 'E-mail ou senha inválidos.';
    export const INVALID_SESSION_MESSAGE = 'Sessão inválida ou expirada. Entre novamente.';
    ```

  - Criar `src/auth/auth.types.ts`:

    ```ts
    export interface PublicUser {
      id: string;
      name: string;
      email: string;
    }

    export interface LoginResult {
      accessToken: string;
      user: PublicUser;
    }

    export interface TokenPayload {
      sub: string;
    }

    export interface AuthenticatedRequest {
      headers: Record<string, string | string[] | undefined>;
      userId?: string;
    }
    ```

  - Criar `src/auth/dto/transforms.ts`:

    ```ts
    import { TransformFnParams } from 'class-transformer';

    // Só mexe em strings: outro tipo segue intacto e cai na validação de tipo (400).
    export function trim({ value }: TransformFnParams): unknown {
      return typeof value === 'string' ? value.trim() : value;
    }

    export function normalizeEmail({ value }: TransformFnParams): unknown {
      return typeof value === 'string' ? value.trim().toLowerCase() : value;
    }
    ```

  - Criar `src/auth/dto/register.dto.ts`:

    ```ts
    import { Transform } from 'class-transformer';
    import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
    import { MaxUtf8Bytes } from '../max-utf8-bytes.decorator';
    import { normalizeEmail, trim } from './transforms';

    export class RegisterDto {
      @Transform(trim)
      @IsString({ message: 'O nome deve ser um texto.' })
      @Length(1, 100, { message: 'O nome deve ter de 1 a 100 caracteres.' })
      name: string;

      @Transform(normalizeEmail)
      @IsString({ message: 'O e-mail deve ser um texto.' })
      @IsEmail({}, { message: 'Informe um e-mail válido.' })
      @MaxLength(254, { message: 'O e-mail deve ter no máximo 254 caracteres.' })
      email: string;

      @IsString({ message: 'A senha deve ser um texto.' })
      @Length(8, 72, { message: 'A senha deve ter de 8 a 72 caracteres.' })
      @MaxUtf8Bytes(72, { message: 'A senha deve ter no máximo 72 bytes.' })
      password: string;
    }
    ```

  - Criar `src/auth/dto/login.dto.ts`:

    ```ts
    import { Transform } from 'class-transformer';
    import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
    import { MaxUtf8Bytes } from '../max-utf8-bytes.decorator';
    import { normalizeEmail } from './transforms';

    export class LoginDto {
      @Transform(normalizeEmail)
      @IsString({ message: 'O e-mail deve ser um texto.' })
      @IsEmail({}, { message: 'Informe um e-mail válido.' })
      @MaxLength(254, { message: 'O e-mail deve ter no máximo 254 caracteres.' })
      email: string;

      @IsString({ message: 'A senha deve ser um texto.' })
      @IsNotEmpty({ message: 'Informe a senha.' })
      @MaxUtf8Bytes(72, { message: 'A senha deve ter no máximo 72 bytes.' })
      password: string;
    }
    ```

  - Os DTOs só passam a ser exercitados por HTTP no passo 4; aqui basta compilarem. Rodar as linhas `[3]` e commitar.
- [ ] 4. Criar `AuthService`, guard JWT, `AuthController` (`/auth/register`, `/auth/login`, `/auth/me`), `AuthModule`, o filtro de JSON malformado e os testes HTTP com o dublê em memória (R1, R7, R8, R9, R10, R11, R12, R13, R14).
  - Criar `src/auth/auth.service.ts`:

    ```ts
    import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
    import { JwtService } from '@nestjs/jwt';
    import { EmailTakenError, StoredUser, UsersRepository } from '../users/users.repository';
    import { EMAIL_TAKEN_MESSAGE, INVALID_CREDENTIALS_MESSAGE, INVALID_SESSION_MESSAGE } from './auth.messages';
    import type { LoginResult, PublicUser, TokenPayload } from './auth.types';
    import { LoginDto } from './dto/login.dto';
    import { RegisterDto } from './dto/register.dto';
    import { hashPassword, verifyPassword } from './password';

    // Só estes três campos saem do serviço: nunca a senha nem o hash (R9).
    function toPublicUser(user: StoredUser): PublicUser {
      return { id: user.id, name: user.name, email: user.email };
    }

    @Injectable()
    export class AuthService {
      // Hash de comparação para e-mail inexistente: o tempo do 401 fica parecido (R11).
      private readonly dummyHash = hashPassword('senha-de-comparacao');

      constructor(
        private readonly users: UsersRepository,
        private readonly jwt: JwtService,
      ) {}

      async register(dto: RegisterDto): Promise<PublicUser> {
        if (await this.users.findByEmail(dto.email)) {
          throw new ConflictException(EMAIL_TAKEN_MESSAGE);
        }
        try {
          const passwordHash = await hashPassword(dto.password);
          const user = await this.users.create({ name: dto.name, email: dto.email, passwordHash });
          return toPublicUser(user);
        } catch (error) {
          if (error instanceof EmailTakenError) {
            throw new ConflictException(EMAIL_TAKEN_MESSAGE);
          }
          throw error;
        }
      }

      async login(dto: LoginDto): Promise<LoginResult> {
        const user = await this.users.findByEmail(dto.email);
        const stored = user ? user.passwordHash : await this.dummyHash;
        const valid = await verifyPassword(dto.password, stored);
        if (!user || !valid) {
          throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }
        const payload: TokenPayload = { sub: user.id };
        const accessToken = await this.jwt.signAsync(payload);
        return { accessToken, user: toPublicUser(user) };
      }

      async me(userId: string): Promise<PublicUser> {
        const user = await this.users.findById(userId);
        if (!user) {
          throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
        }
        return toPublicUser(user);
      }
    }
    ```

  - Criar `src/auth/auth.guard.ts`:

    ```ts
    import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
    import { JwtService } from '@nestjs/jwt';
    import { INVALID_SESSION_MESSAGE } from './auth.messages';
    import type { AuthenticatedRequest, TokenPayload } from './auth.types';

    // Exige Authorization: Bearer com JWT válido e guarda o sub em request.userId (R12).
    @Injectable()
    export class JwtAuthGuard implements CanActivate {
      constructor(private readonly jwt: JwtService) {}

      async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const header = request.headers.authorization;
        const [scheme, token] = typeof header === 'string' ? header.split(' ') : [];
        if (scheme !== 'Bearer' || !token) {
          throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
        }
        try {
          const payload = await this.jwt.verifyAsync<TokenPayload>(token);
          if (typeof payload.sub !== 'string') {
            throw new Error('sub ausente');
          }
          request.userId = payload.sub;
        } catch {
          throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
        }
        return true;
      }
    }
    ```

  - Criar `src/auth/auth.controller.ts`:

    ```ts
    import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
    import { JwtAuthGuard } from './auth.guard';
    import { AuthService } from './auth.service';
    import type { AuthenticatedRequest, LoginResult, PublicUser } from './auth.types';
    import { LoginDto } from './dto/login.dto';
    import { RegisterDto } from './dto/register.dto';

    @Controller('auth')
    export class AuthController {
      constructor(private readonly auth: AuthService) {}

      @Post('register')
      register(@Body() dto: RegisterDto): Promise<PublicUser> {
        return this.auth.register(dto);
      }

      @Post('login')
      @HttpCode(200)
      login(@Body() dto: LoginDto): Promise<LoginResult> {
        return this.auth.login(dto);
      }

      @Get('me')
      @UseGuards(JwtAuthGuard)
      me(@Req() request: AuthenticatedRequest): Promise<PublicUser> {
        return this.auth.me(request.userId ?? '');
      }
    }
    ```

  - Criar `src/auth/auth.module.ts` (`expiresIn` em segundos: 3600 = 1 hora; número evita erro de tipo do `jsonwebtoken`):

    ```ts
    import { Module } from '@nestjs/common';
    import { JwtModule } from '@nestjs/jwt';
    import { UsersModule } from '../users/users.module';
    import { AuthController } from './auth.controller';
    import { JwtAuthGuard } from './auth.guard';
    import { AuthService } from './auth.service';

    const ONE_HOUR_IN_SECONDS = 3600;

    @Module({
      imports: [
        UsersModule,
        JwtModule.registerAsync({
          // Lido na criação do módulo: o main.ts já garantiu que JWT_SECRET existe (R5).
          useFactory: () => ({
            secret: process.env.JWT_SECRET,
            signOptions: { expiresIn: ONE_HOUR_IN_SECONDS },
          }),
        }),
      ],
      controllers: [AuthController],
      providers: [AuthService, JwtAuthGuard],
    })
    export class AuthModule {}
    ```

  - Substituir `src/app.module.ts` pela versão final:

    ```ts
    import { Module } from '@nestjs/common';
    import { AuthModule } from './auth/auth.module';
    import { DatabaseModule } from './database/database.module';
    import { HealthModule } from './health/health.module';
    import { UsersModule } from './users/users.module';

    @Module({ imports: [DatabaseModule, HealthModule, UsersModule, AuthModule] })
    export class AppModule {}
    ```

  - Criar `src/http/invalid-json.filter.ts`. Motivo: com JSON malformado, o Express gera um `SyntaxError` cuja mensagem traz um trecho do corpo enviado (no protótipo, `{"password":segredo123}` devolveu `Unexpected token 's', ..."password":segredo123"... is not valid JSON`), e o Nest repassa essa mensagem no `400`. Isso violaria R9. O Nest converte esse erro em `BadRequestException` com `cause` igual ao `SyntaxError`; o filtro troca a mensagem por uma fixa e devolve os demais `BadRequestException` sem mudança.

    ```ts
    import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter } from '@nestjs/common';

    interface JsonResponse {
      status(code: number): { json(body: unknown): unknown };
    }

    export const INVALID_JSON_MESSAGE = 'O corpo da requisição não é um JSON válido.';

    // O erro do JSON.parse traz um trecho do corpo, que pode conter a senha: troca por mensagem fixa (R9).
    @Catch(BadRequestException)
    export class InvalidJsonFilter implements ExceptionFilter {
      catch(exception: BadRequestException, host: ArgumentsHost): void {
        const response = host.switchToHttp().getResponse<JsonResponse>();
        const body =
          exception.cause instanceof SyntaxError
            ? { statusCode: 400, message: INVALID_JSON_MESSAGE, error: 'Bad Request' }
            : exception.getResponse();
        response.status(exception.getStatus()).json(body);
      }
    }
    ```

  - Substituir `src/app.setup.ts` pela versão final (o `main.ts` não muda, porque já chama `configureApp`):

    ```ts
    import { INestApplication } from '@nestjs/common';
    import { InvalidJsonFilter } from './http/invalid-json.filter';
    import { createValidationPipe } from './validation';

    // Configuração HTTP comum ao main.ts e aos testes: o mesmo pipe e o mesmo filtro (R7, R14).
    export function configureApp(app: INestApplication): void {
      app.useGlobalPipes(createValidationPipe());
      app.useGlobalFilters(new InvalidJsonFilter());
    }
    ```

  - Criar `src/testing/create-test-app.ts` (fica fora do build por `tsconfig.build.json`):

    ```ts
    import { INestApplication } from '@nestjs/common';
    import { Test } from '@nestjs/testing';
    import { AuthModule } from '../auth/auth.module';
    import { HealthModule } from '../health/health.module';
    import { InMemoryUsersRepository } from '../users/in-memory-users.repository';
    import { UsersModule } from '../users/users.module';
    import { UsersRepository } from '../users/users.repository';
    import { configureApp } from '../app.setup';

    export interface TestApp {
      app: INestApplication;
      users: InMemoryUsersRepository;
    }

    // Sobe o app em memória sem AppModule: sem banco e sem a checagem de ambiente do main.ts (R14).
    export async function createTestApp(): Promise<TestApp> {
      const users = new InMemoryUsersRepository();
      const moduleRef = await Test.createTestingModule({
        imports: [HealthModule, UsersModule, AuthModule],
      })
        .overrideProvider(UsersRepository)
        .useValue(users)
        .compile();
      const app = moduleRef.createNestApplication();
      configureApp(app);
      await app.init();
      return { app, users };
    }
    ```

  - Criar `src/auth/auth.controller.spec.ts`. O caso "senha acima de 72 bytes" usa `'ç'.repeat(37)`: 37 caracteres (dentro de 8 a 72) e 74 bytes.

    ```ts
    import { INestApplication } from '@nestjs/common';
    import request from 'supertest';
    import { createTestApp } from '../testing/create-test-app';
    import { InMemoryUsersRepository } from '../users/in-memory-users.repository';

    const PASSWORD = 'segredo123';
    const FORBIDDEN_KEYS = ['password', 'passwordHash', 'password_hash'];

    function expectNoSecrets(body: unknown): void {
      const text = JSON.stringify(body);
      for (const key of FORBIDDEN_KEYS) {
        expect(text).not.toContain(`"${key}"`);
      }
      expect(text).not.toContain(PASSWORD);
    }

    describe('AuthController (HTTP)', () => {
      let app: INestApplication;
      let users: InMemoryUsersRepository;

      beforeAll(async () => {
        process.env.JWT_SECRET = 'segredo-dos-testes';
        ({ app, users } = await createTestApp());
      });

      afterAll(async () => {
        await app.close();
      });

      beforeEach(() => {
        users.users.clear();
      });

      function register(body: object) {
        return request(app.getHttpServer()).post('/auth/register').send(body);
      }

      function login(body: object) {
        return request(app.getHttpServer()).post('/auth/login').send(body);
      }

      async function registerAna(): Promise<void> {
        const response = await register({ name: 'Ana', email: 'ana@ex.com', password: PASSWORD });
        expect(response.status).toBe(201);
      }

      describe('POST /auth/register', () => {
        it('cadastra com 201, normaliza nome e e-mail e grava só o hash', async () => {
          const response = await register({ name: '  Ana  ', email: '  Ana@Ex.com ', password: PASSWORD });
          expect(response.status).toBe(201);
          expect(Object.keys(response.body).sort()).toEqual(['email', 'id', 'name']);
          expect(response.body).toMatchObject({ name: 'Ana', email: 'ana@ex.com' });
          expectNoSecrets(response.body);
          const stored = await users.findById(response.body.id);
          expect(stored?.passwordHash).toBeDefined();
          expect(stored?.passwordHash).not.toBe(PASSWORD);
          expect(stored?.passwordHash).not.toContain(PASSWORD);
        });

        it('devolve 409 para e-mail repetido com caixa diferente', async () => {
          await registerAna();
          const response = await register({ name: 'Outra Ana', email: 'ANA@EX.COM', password: PASSWORD });
          expect(response.status).toBe(409);
          expect(response.body).toEqual({
            statusCode: 409,
            message: 'Este e-mail já está cadastrado.',
            error: 'Conflict',
          });
        });

        it.each([
          ['name vazio', { name: '   ', email: 'ana@ex.com', password: PASSWORD }],
          ['e-mail inválido', { name: 'Ana', email: 'ana-sem-arroba', password: PASSWORD }],
          ['senha curta', { name: 'Ana', email: 'ana@ex.com', password: 'curta' }],
          ['senha acima de 72 bytes', { name: 'Ana', email: 'ana@ex.com', password: 'ç'.repeat(37) }],
          ['campo ausente', { email: 'ana@ex.com', password: PASSWORD }],
          ['tipo errado', { name: 'Ana', email: 123, password: PASSWORD }],
        ])('devolve 400 para %s', async (_case, body) => {
          const response = await register(body);
          expect(response.status).toBe(400);
          expect(response.body.statusCode).toBe(400);
          expect(response.body.error).toBe('Bad Request');
          expect(Array.isArray(response.body.message)).toBe(true);
          expect(response.body.message.length).toBeGreaterThan(0);
          expect(users.users.size).toBe(0);
        });

        it('devolve 400 sem ecoar o corpo quando o JSON é malformado', async () => {
          const response = await request(app.getHttpServer())
            .post('/auth/register')
            .set('Content-Type', 'application/json')
            .send(`{"name":"Ana","email":"ana@ex.com","password":${PASSWORD}}`);
          expect(response.status).toBe(400);
          expect(response.body).toEqual({
            statusCode: 400,
            message: 'O corpo da requisição não é um JSON válido.',
            error: 'Bad Request',
          });
          expectNoSecrets(response.body);
        });

        it('mostra mensagens de validação em pt-BR', async () => {
          const response = await register({ name: 'Ana', email: 'ana@ex.com', password: 'curta' });
          expect(response.body.message).toContain('A senha deve ter de 8 a 72 caracteres.');
        });
      });

      describe('POST /auth/login', () => {
        it('devolve 200 com accessToken e user para credenciais corretas', async () => {
          await registerAna();
          const response = await login({ email: ' ANA@ex.com ', password: PASSWORD });
          expect(response.status).toBe(200);
          expect(typeof response.body.accessToken).toBe('string');
          expect(response.body.user).toMatchObject({ name: 'Ana', email: 'ana@ex.com' });
          expect(Object.keys(response.body.user).sort()).toEqual(['email', 'id', 'name']);
          expectNoSecrets(response.body);
        });

        it('devolve 401 com a mesma message para senha errada e e-mail inexistente', async () => {
          await registerAna();
          const wrongPassword = await login({ email: 'ana@ex.com', password: 'senha-errada' });
          const unknownEmail = await login({ email: 'ninguem@ex.com', password: PASSWORD });
          expect(wrongPassword.status).toBe(401);
          expect(unknownEmail.status).toBe(401);
          expect(wrongPassword.body.message).toBe('E-mail ou senha inválidos.');
          expect(unknownEmail.body).toEqual(wrongPassword.body);
        });

        it('devolve 400 para corpo inválido', async () => {
          const response = await login({ email: 'ana@ex.com' });
          expect(response.status).toBe(400);
        });
      });

      describe('GET /auth/me', () => {
        it('devolve 200 com o usuário do token', async () => {
          await registerAna();
          const { body } = await login({ email: 'ana@ex.com', password: PASSWORD });
          const response = await request(app.getHttpServer())
            .get('/auth/me')
            .set('Authorization', `Bearer ${body.accessToken}`);
          expect(response.status).toBe(200);
          expect(response.body).toEqual(body.user);
          expectNoSecrets(response.body);
        });

        it('devolve 401 sem cabeçalho Authorization', async () => {
          const response = await request(app.getHttpServer()).get('/auth/me');
          expect(response.status).toBe(401);
          expect(response.body.message).toBe('Sessão inválida ou expirada. Entre novamente.');
        });

        it('devolve 401 com token inválido', async () => {
          const response = await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Bearer abc');
          expect(response.status).toBe(401);
        });

        it('devolve 401 quando o usuário do token não existe mais', async () => {
          await registerAna();
          const { body } = await login({ email: 'ana@ex.com', password: PASSWORD });
          users.users.clear();
          const response = await request(app.getHttpServer())
            .get('/auth/me')
            .set('Authorization', `Bearer ${body.accessToken}`);
          expect(response.status).toBe(401);
        });
      });
    });
    ```

  - Rodar as linhas `[4]` (a última sobe o stack com Docker e exercita cadastro e login contra o PostgreSQL real) e commitar.
- [ ] 5. Reescrever o `README.md` para o app NestJS (R18).
  - Substituir `README.md` inteiro por:

    ````markdown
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
    ````

  - O README não pode citar `/items` nem `app.py`. Rodar as linhas `[5]` e commitar.

## Riscos
- Passo 1: Nest 12 é só ESM. Sem `--experimental-vm-modules` no script `test`, o Jest falha com `Must use import to load ES Module` ao importar `@nestjs/testing`. Sem `isolatedModules: true`, o `ts-jest` emite o aviso TS151002. Manter os dois exatamente como no plano.
- Passo 1: TypeScript fica em 6.0.3. O `ts-jest` 29.4.15 exige TypeScript abaixo de 7 e o `@nestjs/cli` 12 traz TypeScript 6. Não atualizar para 7.
- Passo 1: com TypeScript 6, `types` precisa listar `node` e `jest`; sem isso `describe`, `expect` e `Buffer` deixam de existir para o `tsc`.
- Entre os passos 1 e 2, o `compose.yaml` ainda descreve o app Python (porta 8000, healthcheck em Python), então o stack não sobe nesse intervalo. `docker compose config -q` continua válido, e por isso o `factory/checks/api.sh` passa. O passo 2 corrige.
- Passo 2: o comentário original do `compose.yaml` cita `container_name` e precisa sair, porque o critério 5 da spec faz `grep` pela palavra no arquivo.
- Passo 2: `UsersModule` não usa `TypeOrmModule.forFeature`. Se usar, o `Test.createTestingModule` dos testes exige um `DataSource` e quebra o requisito de rodar sem PostgreSQL.
- Passo 2: o CLI do TypeORM roda `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"` por causa de `PrimaryGeneratedColumn('uuid')`. É inofensivo, porque o usuário do banco no compose é superusuário. A migration usa `gen_random_uuid()`, nativo do PostgreSQL 13 ou mais novo.
- Passos 2 e 4: as linhas de prova com Docker usam o projeto `apiplan` e a porta 5300 (porta do job). Se a porta estiver ocupada, liberar antes de rodar. O `trap` faz `docker compose -p apiplan down -v` mesmo quando a linha falha.
- Passo 3: o `IsByteLength` do class-validator usa `encodeURI`, que lança erro com surrogate UTF-16 solto e geraria `500`. Por isso existe o decorator próprio com `Buffer.byteLength`.
- Passo 4: interface em parâmetro de método decorado exige `import type`, senão aparece o erro TS1272 com `isolatedModules` e `emitDecoratorMetadata`. Os arquivos do plano já fazem isso.
- Passo 4: sem o `InvalidJsonFilter`, um corpo JSON malformado como `{"password":segredo123}` volta no `400` com o trecho da senha na `message` (confirmado no protótipo). O teste `devolve 400 sem ecoar o corpo quando o JSON é malformado` cobre isso; não remover o filtro.
- Passo 4: `expiresIn` como número (3600). Um texto como `'1h'` pode falhar na checagem de tipo do `jsonwebtoken`.
- Segurança: o `JWT_SECRET` padrão do compose serve só para desenvolvimento local. O app exige a variável, e o README manda definir `API_JWT_SECRET` fora do ambiente local.

## Prova
```validate
[1] npm ci --no-audit --no-fund && npm run typecheck && npm run build && npm test
[1] test ! -e app.py && test ! -e tests/test_app.py && test ! -e test && test -f src/main.ts && test -f src/app.module.ts && test -f nest-cli.json && test -f tsconfig.json && test -f tsconfig.build.json && test -f package-lock.json
[1] git check-ignore -q node_modules/x && git check-ignore -q dist/x && git check-ignore -q .env && test -z "$(grep -E 'pycache|pyc' .gitignore)"
[1] grep -qx '!src/' .dockerignore && grep -qx '!package-lock.json' .dockerignore && test -z "$(grep -x '!app.py' .dockerignore)"
[1] node -e 'const p=require("./package.json");for(const s of ["build","start","test","typecheck"]){if(!p.scripts[s])process.exit(1)}if(p.engines.node!==">=24")process.exit(1)'
[1] npm run build && bash -c 'out=$(env -u JWT_SECRET DATABASE_URL=postgres://x node dist/main 2>&1); test $? -ne 0 && echo "$out" | grep -q JWT_SECRET'
[1] npm run build && bash -c 'out=$(env -u DATABASE_URL JWT_SECRET=x node dist/main 2>&1); test $? -ne 0 && echo "$out" | grep -q DATABASE_URL'
[1] grep -q 'FROM node:24-alpine AS build' Dockerfile && grep -q 'npm ci --omit=dev' Dockerfile && grep -qx 'USER node' Dockerfile && grep -qx 'EXPOSE 3000' Dockerfile
[1] grep -q actions/setup-node .github/workflows/checks.yml && grep -q 'npm ci' .github/workflows/checks.yml && grep -q 'npm run typecheck' .github/workflows/checks.yml && grep -q 'npm run build' .github/workflows/checks.yml && grep -q 'npm test' .github/workflows/checks.yml && grep -q 'docker compose config -q' .github/workflows/checks.yml && test -z "$(grep -i python .github/workflows/checks.yml)"
[2] npm test -- src/database src/users
[2] node -e 'const p=require("./package.json");if(p.scripts["migration:run"]!=="typeorm migration:run -d dist/database/data-source.js")process.exit(1)'
[2] grep -q gen_random_uuid src/database/migrations/1796601600000-CreateUsersTable.ts && grep -q password_hash src/database/migrations/1796601600000-CreateUsersTable.ts && grep -q 'CREATE UNIQUE INDEX "users_email_unique"' src/database/migrations/1796601600000-CreateUsersTable.ts && test -z "$(grep -rn synchronize src/ | grep -v 'synchronize: false')"
[2] test -z "$(grep -n container_name compose.yaml)" && docker compose config -q
[2] bash -c 'set -e; trap "docker compose -p apiplan down -v" EXIT; export API_PORT=5300; docker compose -p apiplan up -d --build --wait; curl -sf http://127.0.0.1:5300/health | grep -q "\"status\":\"ok\""; docker compose -p apiplan exec -T api-db psql -U api -d api -c "\d users" | grep -q password_hash; test "$(docker compose -p apiplan exec -T api id -u)" != 0; if out=$(docker compose -p apiplan run --rm --no-deps -e JWT_SECRET= api 2>&1); then exit 1; fi; echo "$out" | grep -q JWT_SECRET'
[3] npm run typecheck && npm test -- src/auth/password.spec.ts
[4] npm run typecheck && npm test -- src/auth src/health
[4] test -n "$(grep -rln supertest src/auth)" && grep -q InvalidJsonFilter src/app.setup.ts && test -f src/auth/auth.module.ts && test -f src/users/users.module.ts && test -f src/database/database.module.ts
[4] bash -c 'set -e; trap "docker compose -p apiplan down -v" EXIT; export API_PORT=5300; docker compose -p apiplan up -d --build --wait; curl -sf -X POST http://127.0.0.1:5300/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Ana\",\"email\":\"Ana@Ex.com\",\"password\":\"segredo123\"}" | grep -q "\"email\":\"ana@ex.com\""; curl -sf -X POST http://127.0.0.1:5300/auth/login -H "Content-Type: application/json" -d "{\"email\":\"ana@ex.com\",\"password\":\"segredo123\"}" | grep -q accessToken; h=$(docker compose -p apiplan exec -T api-db psql -U api -d api -tAc "select password_hash from users"); echo "$h" | grep -q "^scrypt"; test "$h" != segredo123'
[5] bash -c 'for w in NestJS PostgreSQL DATABASE_URL JWT_SECRET API_PORT API_JWT_SECRET /health /auth/register /auth/login /auth/me "npm ci" "npm test" "npm run build" "docker compose up -d --build --wait" "docker compose down -v" migration:create; do grep -qF -- "$w" README.md || exit 1; done' && test -z "$(grep -E '/items|app\.py' README.md)"
npm ci --no-audit --no-fund && npm run typecheck && npm run build && npm test && docker compose config -q
```

Como cada requisito é provado:
- R1: linha `[1]` de existência e ausência de arquivos (`app.py`, `tests/test_app.py`, pasta `test`); linha `[4]` confirma os módulos `auth`, `users` e `database`.
- R2: linha `[1]` do `node -e` (scripts `build`, `start`, `test`, `typecheck` e `engines.node`), linha `[2]` do `migration:run` e a primeira linha `[1]`, que roda `npm ci`, `typecheck`, `build` e `test` sem PostgreSQL.
- R3: linha `[1]` do `git check-ignore` e da ausência de artefatos Python no `.gitignore`; linha `[1]` do `.dockerignore`.
- R4: `src/health/health.controller.spec.ts` (`GET /health` com `200` e `{"status":"ok"}`) e o `curl` em `/health` da linha `[2]` com Docker. `main.ts` escuta em `0.0.0.0` e não chama `setGlobalPrefix` nem `enableCors`.
- R5: as duas linhas `[1]` que rodam `node dist/main` sem `JWT_SECRET` e sem `DATABASE_URL` (código diferente de 0 e nome da variável na saída), `src/config/env.spec.ts`, e o `docker compose run` com `JWT_SECRET=` vazio na linha `[2]`.
- R6: linha `[2]` de `grep` na migration e em `synchronize`, `src/database/database.options.spec.ts`, e o `\d users` contra o banco real na linha `[2]` com Docker, depois de as migrations rodarem na subida.
- R7: casos `400` do `it.each` e o teste de normalização em `src/auth/auth.controller.spec.ts` (linha `[4]`).
- R8: teste `409` com caixa diferente em `auth.controller.spec.ts` e o teste do código `23505` em `src/users/typeorm-users.repository.spec.ts` (linha `[2]`).
- R9: `src/auth/password.spec.ts` (linha `[3]`), `expectNoSecrets` nas respostas de `auth.controller.spec.ts` (inclusive o caso de JSON malformado) e o `password_hash` lido do banco real na linha `[4]` com Docker.
- R10: teste de login `200` com `accessToken` e `user` (linha `[4]`) e o login real na linha `[4]` com Docker.
- R11: teste `401` com a mesma `message` para senha errada e e-mail inexistente (linha `[4]`); o hash de comparação está em `AuthService.login`.
- R12: testes de `GET /auth/me` com token válido, sem cabeçalho, com `Bearer abc` e com usuário removido (linha `[4]`).
- R13: asserções das mensagens `Este e-mail já está cadastrado.`, `E-mail ou senha inválidos.`, `Sessão inválida ou expirada. Entre novamente.` e `A senha deve ter de 8 a 72 caracteres.` em `auth.controller.spec.ts` (linha `[4]`).
- R14: linha `[4]` (`npm test` de `src/auth` e `src/health`, e `supertest` em `src/auth`) e a linha final sem prefixo, que roda a suíte inteira sem banco.
- R15: linha `[1]` do `Dockerfile`; linha `[2]` com Docker sobe a imagem e confirma `id -u` diferente de 0.
- R16: linha `[2]` sem `container_name` e com `docker compose config -q`; linha `[2]` com Docker, que exige `api` e `api-db` saudáveis (`--wait`).
- R17: linha `[1]` do workflow (`actions/setup-node`, comandos npm, `docker compose config -q` e nenhuma menção a Python).
- R18: linha `[5]` com os termos obrigatórios e a ausência de `/items` e `app.py`.

## Histórico
| Data | Autor | Alteração |
| --- | --- | --- |
| 07/12/2026 | agente | Rascunho do plano, com o código validado num protótipo (typecheck, build, 27 testes Jest e stack Docker saudável). |
| 07/12/2026 | agente | Revisão: título do teste em `database.options.spec.ts` passa a conter `synchronize: false`, para a linha `[2]` de prova não encontrar falso positivo. |
