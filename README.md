# StockFlow API

API REST multi-sucursal para **gestión de inventario, transferencias de stock y pedidos**, construida con **Node.js, TypeScript, Express, PostgreSQL, Prisma ORM, JWT + Refresh Tokens, Swagger/OpenAPI, Vitest y Docker**.

[![CI](https://github.com/pabloleonp/stockflow-api/actions/workflows/ci.yml/badge.svg)](https://github.com/pabloleonp/stockflow-api/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

---

## Vista previa

### Panel web interactivo (`/`)
![StockFlow Dashboard](docs/screenshots/dashboard.png)

### Documentación interactiva Swagger / OpenAPI 3.0 (`/docs`)
![StockFlow Swagger UI](docs/screenshots/swagger.png)

---

## Características principales

- **Autenticación JWT + Refresh Token Rotation:** access tokens de corta duración (`15m`) y refresh tokens (`7d`) almacenados como hash SHA-256 en PostgreSQL con revocación en `/auth/refresh` y `/auth/logout`.
- **Control de acceso por roles (RBAC):** roles `ADMIN`, `MANAGER` y `STAFF` aplicados mediante middlewares dedicados.
- **Transacciones atómicas anti-sobreventa:** las transferencias entre sucursales y la creación de pedidos descuentan stock con actualizaciones condicionales (`quantity >= requested`) dentro de transacciones PostgreSQL, evitando condiciones de carrera.
- **Trazabilidad inmutable de inventario:** cada entrada, salida, ajuste, transferencia, reserva o cancelación de pedido genera un registro auditable en `StockMovement`.
- **Máquina de estados en pedidos:** `PENDING -> CONFIRMED -> COMPLETED`, con restauración automática de stock al cancelar (`CANCELLED`).
- **Validación estricta con Zod:** validación tipada de `body`, `query` y `params` con respuestas de error estandarizadas.
- **Documentación interactiva OpenAPI 3.0:** Swagger UI disponible en `/docs` y especificación JSON en `/docs/openapi.json`.
- **Despliegue en 1 comando:** `Dockerfile` multi-stage y `docker-compose.yml` con PostgreSQL 16 + healthcheck + migraciones automáticas.
- **Tests automatizados y CI:** suite con **Vitest + Supertest** y pipeline en **GitHub Actions** (typecheck, tests, build TypeScript y build de imagen Docker).

---

## Modelo de datos (PostgreSQL + Prisma)

```mermaid
erDiagram
    Branch ||--o{ User : assigns
    Branch ||--o{ InventoryItem : holds
    Branch ||--o{ Order : receives
    Product ||--o{ InventoryItem : tracked_in
    Product ||--o{ OrderItem : included_in
    User ||--o{ RefreshToken : owns
    User ||--o{ Order : creates
    User ||--o{ StockMovement : records
    Order ||--|{ OrderItem : contains
    Branch ||--o{ StockMovement : logs
    Product ||--o{ StockMovement : logs
```

---

## Inicio rápido con Docker (1 comando)

```bash
docker compose up --build
```

Esto levanta **PostgreSQL 16** y **StockFlow API** en `http://localhost:3000`, aplicando automáticamente las migraciones de Prisma.

- **Healthcheck:** `http://localhost:3000/api/v1/health`
- **Swagger UI:** `http://localhost:3000/docs`

Para cargar datos de ejemplo (sucursales en Valdivia, Temuco y Santiago, productos y usuarios iniciales):

```bash
docker compose exec api npx tsx prisma/seed.ts
```

Credenciales de prueba del seed:
- **Admin:** `admin@stockflow.cl` / `Admin1234!`
- **Manager:** `manager@stockflow.cl` / `Manager1234!`

---

## Desarrollo local (sin Docker para la API)

```bash
cp .env.example .env
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

### Scripts disponibles

| Comando | Descripción |
|---|---|
| `npm run dev` | Inicia el servidor en modo desarrollo con `tsx watch` |
| `npm run typecheck` | Verifica tipos de TypeScript (`tsc --noEmit`) |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm test` | Ejecuta la suite de tests con Vitest |
| `npm run test:coverage` | Ejecuta tests con reporte de cobertura |
| `npm run prisma:migrate` | Ejecuta migraciones en desarrollo |
| `npm run prisma:seed` | Carga datos iniciales en PostgreSQL |

---

## Endpoints principales (`/api/v1`)

| Módulo | Método | Ruta | Rol requerido | Descripción |
|---|---|---|---|---|
| **Health** | `GET` | `/health` | Público | Estado de la API y PostgreSQL |
| **Auth** | `POST` | `/auth/register` | Público | Registrar usuario (`STAFF`) |
| **Auth** | `POST` | `/auth/login` | Público | Iniciar sesión y emitir tokens |
| **Auth** | `POST` | `/auth/refresh` | Público | Rotar refresh token |
| **Auth** | `POST` | `/auth/logout` | Público | Revocar refresh token |
| **Auth** | `GET` | `/auth/me` | Autenticado | Perfil del usuario actual |
| **Branches** | `GET` | `/branches` | Autenticado | Listar sucursales |
| **Branches** | `POST` | `/branches` | `ADMIN` | Crear sucursal |
| **Products** | `GET` | `/products` | Autenticado | Listar productos (paginado + filtros) |
| **Products** | `POST` | `/products` | `ADMIN`, `MANAGER` | Crear producto |
| **Inventory** | `GET` | `/inventory` | Autenticado | Stock por sucursal + alerta `lowStock` |
| **Inventory** | `POST` | `/inventory/adjust` | `ADMIN`, `MANAGER` | Entrada, salida o ajuste atómico |
| **Inventory** | `POST` | `/inventory/transfer` | `ADMIN`, `MANAGER` | Transferencia atómica entre sucursales |
| **Inventory** | `GET` | `/inventory/movements` | Autenticado | Historial de movimientos de stock |
| **Orders** | `GET` | `/orders` | Autenticado | Listar pedidos con paginación |
| **Orders** | `POST` | `/orders` | Autenticado | Crear pedido (descuenta stock atómicamente) |
| **Orders** | `PATCH` | `/orders/:id/status` | `ADMIN`, `MANAGER` | Cambiar estado (restaura stock al cancelar) |

---

## Estructura del proyecto

```text
├── .github/workflows/ci.yml   # Pipeline CI (typecheck, tests, build, Docker)
├── prisma/
│   ├── schema.prisma          # Esquema relacional PostgreSQL
│   ├── migrations/            # Migraciones SQL listas para producción
│   └── seed.ts                # Datos iniciales multi-sucursal
├── src/
│   ├── config/                # Validación de variables de entorno y cliente Prisma
│   ├── docs/                  # Especificación OpenAPI 3.0
│   ├── middlewares/           # Auth JWT, RBAC, validación Zod y manejo de errores
│   ├── modules/               # Módulos por dominio: auth, branches, products, inventory, orders
│   ├── utils/                 # Clases de error, utilidades JWT y asyncHandler
│   ├── app.ts                 # Configuración Express
│   └── server.ts              # Arranque HTTP y apagado elegante (SIGTERM/SIGINT)
├── tests/                     # Suite Vitest + Supertest
├── Dockerfile                 # Imagen multi-stage Node 22 Alpine
└── docker-compose.yml         # PostgreSQL 16 + API listos con 1 comando
```

---

## Autor

**Pablo Ignacio León Ponce** — Desarrollador Full Stack / Frontend / Mobile (Valdivia, Chile)  
GitHub: [@pabloleonp](https://github.com/pabloleonp)
