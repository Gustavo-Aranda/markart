# Markart

Aplicação web (Mobile-First e Desktop) para gerenciar **listas de compras compartilhadas da família**.

Qualquer membro da família pode criar "carrinhos" (com ou sem data prevista), adicionar produtos rapidamente com autocompletar inteligente, agrupar itens por corredor do mercado e usar o modo focado **"Ida ao Mercado"** para marcar compras e transferir ou reaproveitar itens faltantes.

> **Status:** MVP (V1) em desenvolvimento. Offline completo, sincronização em tempo real, PWA e registro de preços ficam para a V2.

## Funcionalidades atuais

- Login sem senha (Magic Link por e-mail e Google) via Supabase Auth
- Criação de famílias e convite por código/link (compartilhável no WhatsApp)
- CRUD e duplicação de carrinhos (exclusão permitida apenas ao criador)
- Adição rápida de itens com autocompletar baseado no histórico da família
- Soma automática de itens duplicados, com opção de desfazer ou manter separado
- Detalhamento e remoção de itens (restritos ao criador da lista ou a quem adicionou o respectivo item)
- Agrupamento por corredor ou ordem de inserção
- Modo **"Ida ao Mercado"** em equipe (*"Alguém mais vai com você?"*), com checklist e finalização exclusivos para quem está na compra, tela sempre ativa (Screen Wake Lock API) e seção recolhível **"No Carrinho"**
- Finalização de compra com transferência de itens faltantes (para lista aberta ou nova lista) ou reaproveitamento ao criar o próximo carrinho

## Stack

| Camada | Tecnologias |
| :--- | :--- |
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query |
| Backend | Python, FastAPI, SQLAlchemy 2.0 (async), Alembic, Pydantic |
| Banco/Auth | Supabase (PostgreSQL + Auth) |
| Hospedagem | Vercel (monorepo com frontend e backend) |

## Estrutura

```text
Markart/
├── backend/
│   ├── app/
│   │   ├── core/        # config, database, security (JWT), exceptions
│   │   ├── modules/     # households, lists, items (router, schemas, service, repository, models)
│   │   └── main.py
│   ├── alembic/         # migrações do banco
│   ├── tests/
│   └── requirements.txt
├── frontend/            # aplicação Next.js
├── docs/                # especificação e plano de execução (ignorado pelo Git)
└── vercel.json          # roteamento: /api/* -> FastAPI, demais rotas -> Next.js
```

A arquitetura do backend é um monólito modular em camadas: `router` + `schemas` (HTTP) → `service` (regras de negócio) → `repository` + `models` (persistência).

## Pré-requisitos

- Python 3.13+
- Node.js 22+
- Um projeto no [Supabase](https://supabase.com) com a extensão `pg_trgm` habilitada
- Provedores de Auth configurados no Supabase (Email e, opcionalmente, Google)

## Configuração

### 1. Variáveis de ambiente

Copie os modelos e preencha com os dados do seu projeto Supabase:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

**Backend (`backend/.env`):**

| Variável | Descrição |
| :--- | :--- |
| `DATABASE_URL` | Transaction Pooler (porta `6543`), usada pela API |
| `DIRECT_URL` | Conexão direta/Session Pooler (porta `5432`), usada pelo Alembic |
| `SUPABASE_URL` | URL base do projeto (ex.: `https://<ref>.supabase.co`, sem `/rest/v1/`) |
| `SUPABASE_JWT_SECRET` | Necessário apenas se o projeto assina JWT com HS256 |
| `CORS_ORIGINS` | Origens permitidas, separadas por vírgula |
| `ENVIRONMENT` | `development` ou `production` |

**Frontend (`frontend/.env.local`):**

| Variável | Descrição |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL base do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key do Supabase (nunca use a secret key) |
| `NEXT_PUBLIC_API_URL` | `/api` |
| `BACKEND_INTERNAL_URL` | `http://127.0.0.1:8000` (proxy usado em desenvolvimento) |

No Supabase, em **Authentication → URL Configuration**, adicione `http://localhost:3000/**` às Redirect URLs.

### 2. Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows (Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
alembic upgrade head          # aplica o schema no banco
uvicorn app.main:app --reload --port 8000
```

API em `http://localhost:8000` e documentação Swagger em `http://localhost:8000/api/docs`.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Acesse `http://localhost:3000`. Em desenvolvimento, as chamadas a `/api/*` são redirecionadas para o backend na porta 8000.

> No PowerShell, se a execução de scripts estiver bloqueada, use `npm.cmd` no lugar de `npm`.

## Testes e verificações

```bash
# Backend
cd backend
pytest -v

# Frontend
cd frontend
npm run lint
npm run build
```

## Migrações (Alembic)

O Alembic é a fonte única de verdade do schema e usa `DIRECT_URL`.

```bash
cd backend
alembic revision --autogenerate -m "descricao"
alembic upgrade head
```

## Deploy

O projeto é publicado na Vercel como monorepo (ver `vercel.json`): o frontend Next.js atende as rotas gerais e o FastAPI atende `/api/*`. Configure as mesmas variáveis de ambiente no painel da Vercel e adicione a URL de produção às Redirect URLs do Supabase Auth.

## Roadmap

- [x] Etapa 0–1: Supabase, ambiente base e deploy
- [x] Etapa 2: Autenticação e famílias
- [x] Etapa 3: Carrinhos / listas de compras
- [x] Etapa 4: Itens, autocompletar e corredores
- [x] Etapa 5: Modo "Ida ao Mercado", check de itens e conclusão com transferência
- [ ] Etapa 6: Testes, polimento mobile e liberação do MVP
