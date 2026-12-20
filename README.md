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

For an existing installation, keep its current `.env` values instead of
replacing them from the example. In particular, preserve the configured
`POSTGRES_DB` value so it continues to match the database already stored in the
existing PostgreSQL volume.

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
  `shopsphere_postgres_data`, mounted at PostgreSQL's data directory. This
  established volume name is intentionally retained for compatibility with
  existing installations.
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
- Compose container identifiers are configured with the `plantora-` prefix;
  the names take effect when services are recreated. The Compose project
  identity and the `shopsphere_postgres_data` volume name are unchanged.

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

## Cloud & DevOps Roadmap

The following tools describe a planned engineering roadmap, not the current
deployment:

- **CI/CD:** Jenkins and GitHub Actions for automated build, test, and release
  workflows.
- **Containerization and orchestration:** Docker and Docker Compose are
  implemented for local services; Kubernetes and Helm are planned for
  orchestrated deployments.
- **Cloud:** AWS EC2, ECR, EKS, S3, and IAM are planned building blocks.
- **Infrastructure as Code:** Terraform is planned to define and manage cloud
  resources.
- **Configuration management:** Ansible is planned for host or service
  configuration where needed.
- **Monitoring:** Prometheus and Grafana are planned for metrics and
  dashboards.
- **Code quality:** SonarQube is planned for automated code analysis.
- **Container security:** Trivy is planned to scan container images before
  publication and deployment.
- **Logging:** The ELK Stack is planned for centralized log collection and
  search.

## Planned CI/CD Architecture

This diagram represents a target workflow. Jenkins and GitHub Actions are
alternatives under consideration; neither pipeline is currently configured.

```mermaid
flowchart LR
    GitHub["GitHub repository"]
    CI["Jenkins or GitHub Actions<br/>(planned)"]
    BuildTest["Build and Test<br/>(planned)"]
    Sonar["SonarQube analysis<br/>(planned)"]
    Docker["Docker image build<br/>(planned pipeline step)"]
    Trivy["Trivy image scan<br/>(planned)"]
    ECR["Amazon ECR<br/>(planned registry)"]
    EKS["Kubernetes deployment on Amazon EKS<br/>via Helm (planned)"]
    Metrics["Prometheus and Grafana<br/>(planned monitoring)"]
    Logs["ELK Stack<br/>(planned logging)"]

    GitHub --> CI --> BuildTest --> Sonar --> Docker --> Trivy --> ECR --> EKS
    EKS --> Metrics
    EKS --> Logs
```

## Implementation Status

Status below is based on the code and deployment files in this repository.
Planned items have not been presented as implemented or tested.

### Implemented and verified in the repository

- React, TypeScript, Vite, and CSS frontend.
- Python/FastAPI backend with SQLAlchemy and PostgreSQL integration.
- Docker and Docker Compose services for the frontend, backend, PostgreSQL,
  and Redis.
- Nginx serving the built frontend; PostgreSQL and uploaded images use named
  Docker volumes.
- Buyer, seller, and administrator application workflows documented above.

Redis is provisioned by Compose, but the backend does not currently connect to
it.

### Planned; not yet implemented or tested

- Jenkins or GitHub Actions CI/CD workflows.
- Kubernetes, Helm, and deployment to Amazon EKS.
- AWS EC2, ECR, S3, and IAM infrastructure.
- Terraform and Ansible automation.
- SonarQube analysis, Trivy container scanning, Prometheus/Grafana monitoring,
  and ELK-based logging.

## Future Deployment Architecture

The intended AWS deployment would promote the existing application containers
through a secure, automated delivery pipeline:

1. A GitHub change would trigger Jenkins or GitHub Actions to run the frontend
   build and lint checks and the backend test suite.
2. SonarQube analysis and a Trivy scan would gate publication of the built
   frontend and FastAPI container images to Amazon ECR.
3. Terraform would define AWS infrastructure and IAM permissions. Ansible
   could configure supporting hosts or services where required.
4. Amazon EKS would run the application workloads, with Helm charts managing
   Kubernetes releases. EC2-backed worker capacity is a possible compute
   option; the final topology remains to be designed.
5. Amazon S3 is a planned target for uploaded media. The current application
   instead stores images in the local `plantora_uploads` Docker volume, so S3
   would require an application storage integration.
6. Prometheus and Grafana would provide metrics and dashboards, while the ELK
   Stack would centralize application and infrastructure logs.

The production PostgreSQL hosting approach, network topology, DNS names, and
deployment URLs have not been configured in this repository. The current
Docker Compose URLs describe local development only.
