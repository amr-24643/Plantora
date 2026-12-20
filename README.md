# Plantora — Bring Nature Home

Plantora is a multi-vendor marketplace for discovering plants and gardening
essentials. Buyers can shop listings from independent sellers, sellers can
submit and manage listings, and administrators can review submissions and
manage the marketplace.

## Features

### Buyers

- Browse and search products, including seller listings.
- Filter by category, price range, and availability; sort the results.
- View product photos, variants, seller/store information, and plant care
  details where available.
- Manage a shopping cart and wishlist, place orders, and review order history.

### Sellers

- Apply to become a seller and maintain store details.
- Submit plant or gardening-product listings with multiple photos for review.
- Track listing approval status and administrator feedback.
- Manage listing details, photos, inventory, and availability.
- Review seller orders, update fulfilment status, and view sales summaries.

Sales summaries are informational; seller payouts and payment processing are
not provided by the application.

### Administrators

- Review seller applications and approve, reject, or suspend seller accounts.
- Review plant submissions and approve or reject them with feedback.
- Moderate marketplace listings.
- Manage products, categories, stock, product variants, and images.
- Review users and orders, including order status management.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, CSS, Lucide icons |
| Backend | Python 3.14, FastAPI, SQLAlchemy, Pydantic, Uvicorn |
| Database | PostgreSQL 17 |
| Cache service | Redis 7 (included in Compose; the current backend source does not yet connect to it) |
| Containers and web serving | Docker, Docker Compose, Nginx |

The frontend is built with Node.js 22 and served as static files by Nginx.

## System architecture

```mermaid
flowchart LR
    Browser["Buyer, seller, or admin browser"]
    Web["React + TypeScript frontend<br/>Vite build served by Nginx<br/>:5173"]
    API["FastAPI application<br/>:8000"]
    DB[("PostgreSQL 17<br/>:5432")]
    Uploads[("plantora_uploads volume<br/>/app/uploads")]
    Redis["Redis 7 service<br/>:6379<br/>not currently connected to the API"]

    Browser --> Web
    Web -->|"HTTP API requests"| API
    API --> DB
    API --> Uploads
    Browser -->|"Product images via /uploads"| API
```

## Repository structure

```text
.
├── backend/
│   ├── app/
│   │   ├── routes/             # Authentication, marketplace, seller, and admin routes
│   │   ├── admin_orders.py
│   │   ├── cart.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── marketplace.py
│   │   ├── models.py
│   │   ├── orders.py
│   │   ├── schemas.py
│   │   └── security.py
│   ├── migrations/             # Additive SQL schema changes and migration notes
│   ├── tests/                  # Backend unittest coverage
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/                 # Static icons and favicon
│   ├── src/
│   │   ├── App.tsx             # Storefront and shared application views
│   │   ├── DirectPlantListing.tsx
│   │   ├── SellerAdminPanel.tsx
│   │   ├── SellerPortal.tsx
│   │   ├── sellerApi.ts
│   │   ├── App.css
│   │   └── index.css
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── package-lock.json
├── .env.example
├── docker-compose.yml
└── README.md
```

Generated files, local virtual environments, dependency directories, and local
backups are omitted from this overview.

## Run locally with Docker Compose

### Prerequisites

- Docker Engine with the Docker Compose plugin, or Docker Desktop with Compose.
- The Compose ports `5173`, `8000`, `5432`, and `6379` available on your
  machine.

### Start the application

From the repository root, create a local environment file from the example:

```sh
cp .env.example .env
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
```

Edit `.env` locally. Set the PostgreSQL user, password, and database name, and
provide a strong, locally generated `SECRET_KEY`. Do not commit `.env` or use
development values in a production deployment. Docker Compose passes
`DB_HOST=db` and `DB_PORT=5432` to the backend so it can reach PostgreSQL over
the Compose network.

Build and start the services:

```sh
docker compose up --build -d
docker compose ps
```

To follow backend startup logs:

```sh
docker compose logs -f backend
```

To stop the services while retaining named data volumes:

```sh
docker compose down
```

Avoid adding `-v` to the `down` command when you need to preserve database
records and uploaded images.

## Application URLs

| Service | URL |
| --- | --- |
| Plantora web application | <http://localhost:5173> |
| FastAPI API | <http://localhost:8000> |
| Interactive API documentation | <http://localhost:8000/docs> |
| API health check | <http://localhost:8000/health> |

PostgreSQL is published on port `5432` and Redis on port `6379`.

## Database and image storage

- PostgreSQL data is stored in the Compose named volume
  `shopsphere_postgres_data`, mounted at PostgreSQL's data directory.
- Uploaded product and seller images are stored under `/app/uploads` in the
  backend container. The named volume `plantora_uploads` keeps these files
  available across container recreation; the API serves them from `/uploads`.
- Redis is included as a Compose service, but no Redis client or application
  integration is present in the current backend source. Compose does not
  configure a named Redis data volume.
- On backend startup, SQLAlchemy creates missing tables. The application adds
  starter categories and products only when the corresponding tables are
  empty; it does not reset existing tables or records.
- Compose does not automatically execute the SQL migration files. For an
  existing installation, review
  [`backend/migrations/README.md`](backend/migrations/README.md) and make a
  database backup before applying schema changes.

## Testing and quality checks

### Frontend

```sh
cd frontend
npm ci
npm run build
npm run lint
```

### Backend

Create and activate a Python virtual environment, then install the pinned
requirements:

```sh
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

In PowerShell, activate the environment with
`.venv\Scripts\Activate.ps1`. The backend test module imports application
configuration, so give the test process an isolated SQLite URL and a temporary
test-only signing key rather than production credentials.

Linux or macOS:

```sh
export DATABASE_URL=sqlite://
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
python -m unittest discover -s tests -v
```

PowerShell:

```powershell
$env:DATABASE_URL = "sqlite://"
$env:SECRET_KEY = python -c "import secrets; print(secrets.token_hex(32))"
python -m unittest discover -s tests -v
```

The current backend tests use isolated SQLite databases and temporary upload
directories; they do not require resetting the Compose PostgreSQL database or
its volumes.

## Future improvements

- Integrate Redis with the API for measured, invalidation-aware caching.
- Add frontend interaction tests and a continuous integration workflow for
  builds, linting, and backend tests.
- Move image storage to an object-storage service with CDN delivery for
  production deployments.
- Add a managed migration workflow, production secret management, HTTPS
  termination, and centralized monitoring and logs.
