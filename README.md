# QualiMind AI — AI-Powered Quality Assurance Platform

QualiMind AI is an AI-native quality assurance platform designed to evaluate customer support conversations, measure agent performance, identify policy violations, and improve support quality through AI-powered analysis and human review.

The platform combines Large Language Models (LLMs), Retrieval-Augmented Generation (RAG), configurable quality criteria, and regression testing to provide a structured and measurable approach to customer support quality assurance.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Key Features](#key-features)
3. [Technology Stack](#technology-stack)
4. [System Architecture](#system-architecture)
5. [User Roles](#user-roles)
6. [Project Structure](#project-structure)
7. [Prerequisites](#prerequisites)
8. [Local Installation](#local-installation)
9. [Environment Variables](#environment-variables)
10. [Database Setup](#database-setup)
11. [Running the Application](#running-the-application)
12. [Testing](#testing)
13. [API Overview](#api-overview)
14. [AI Evaluation Workflow](#ai-evaluation-workflow)
15. [Regression Testing](#regression-testing)
16. [Security and Tenant Isolation](#security-and-tenant-isolation)
17. [Deployment](#deployment)
18. [Future Improvements](#future-improvements)

---

## Project Overview

Traditional quality assurance processes often depend on manual conversation reviews, inconsistent evaluation criteria, and time-consuming reporting.

QualiMind AI addresses these challenges by introducing an AI-powered evaluation workflow.

The platform enables organizations to:

- Import customer support conversations.
- Automatically evaluate conversations using AI.
- Measure agent performance against configurable criteria.
- Retrieve relevant knowledge-base information.
- Detect policy violations.
- Review and correct AI-generated evaluations.
- Compare AI model performance using reference datasets.
- Track evaluation accuracy and regression metrics.
- Control model promotion through evaluation thresholds.

The application supports multiple organizations with organization-level data isolation and role-based access control.

---

## Key Features

### 1. Dashboard and Analytics

- Centralized quality assurance dashboard.
- Conversation and evaluation monitoring.
- Quality score tracking.
- Pass/fail evaluation metrics.
- Organization-level performance visibility.

### 2. Conversation Management

- Import customer support conversations.
- Support for structured conversation data.
- Conversation status tracking.
- Conversation details and message history.
- Evaluation history associated with conversations.

### 3. AI-Powered Conversation Evaluation

- Gemini-powered conversation evaluation.
- Configurable quality criteria.
- Weighted scoring.
- Overall quality score calculation.
- Pass/fail decisions.
- Criterion-level evaluation results.
- Evidence-based evaluation summaries.
- Policy violation identification.
- Evaluation latency and token usage tracking.

### 4. Knowledge Base and RAG

- Import organizational knowledge documents.
- Generate text embeddings.
- Store vector representations in Qdrant.
- Retrieve relevant knowledge using vector similarity search.
- Use retrieved context to support AI evaluations.
- Maintain organization-specific knowledge records.

### 5. Human Review

- Review AI-generated evaluations.
- Record reviewer decisions.
- Update final quality scores.
- Add review notes.
- Store corrections and feedback.

### 6. Configurable Quality Criteria

- Create quality criteria configurations.
- Configure criterion weights.
- Maintain criteria versions.
- Set passing score thresholds.
- Activate configurations for evaluation.

### 7. Prompt and Model Management

- Maintain versioned evaluation prompts.
- Configure AI model settings.
- Store model configurations.
- Track model versions and evaluation settings.

### 8. Regression Testing

- Maintain reference datasets.
- Store expected evaluation outcomes.
- Execute regression evaluations.
- Compare expected and actual results.
- Calculate accuracy, precision, recall, and agreement metrics.
- Calculate average score deviation.
- Track true positives, false positives, true negatives, and false negatives.
- Apply model promotion thresholds.

### 9. Multi-Tenant Architecture

- Organization-based data ownership.
- Organization-scoped database records.
- Role-based API authorization.
- Tenant isolation checks.
- Organization-level knowledge and evaluation data.

---

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | Next.js 16 |
| UI Library | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Charts | Recharts |
| Icons | Lucide React |
| State Management | Zustand |
| Validation | Zod |
| Backend | Next.js API Routes |
| ORM | Prisma 6 |
| Primary Database | MySQL-compatible TiDB |
| Vector Database | Qdrant |
| AI Provider | Google Gemini |
| Embeddings | Gemini Embedding |
| Authentication | Custom session-based authentication |
| Password Hashing | bcryptjs |
| Testing | Vitest |
| Deployment | Vercel |
| Version Control | Git and GitHub |

---

## System Architecture

```text
                 QUALIMIND AI
                       |
                       |
              Next.js Application
                       |
             +---------+---------+
             |                   |
         Frontend             API Routes
             |                   |
             |           Authentication
             |           Authorization
             |           Validation
             |                   |
             +---------+---------+
                       |
                 Application Layer
                       |
          +------------+-------------+
          |            |             |
       Prisma       Gemini API    Qdrant
          |            |             |
          |            |             |
       TiDB       AI Evaluation   Vector Search
       MySQL       Embeddings      Knowledge Base
          |
     Application Data
```

### Architecture Components

Frontend

The Next.js application provides the dashboard, conversation management, evaluation screens, knowledge management, and regression testing interfaces.

Backend

Next.js API routes handle application requests, authentication, authorization, input validation, database operations, and AI evaluation workflows.

Primary Database

Prisma manages relational data stored in the MySQL-compatible database.

AI Integration

Google Gemini provides AI-powered evaluation and embedding generation.

Vector Database

Qdrant stores vector representations and supports semantic knowledge retrieval.

---

## User Roles

The platform defines five user roles:

| Role | Responsibility |
|---|---|
| SUPER_ADMIN | Platform-level administration |
| ORG_ADMIN | Organization management |
| QUALITY_MANAGER | Quality configuration and monitoring |
| REVIEWER | Human evaluation review |
| SUPPORT_AGENT | Customer support operations |

Access to protected resources is controlled through role-based authorization and organization-level isolation.

---

## Project Structure

```text
qualimind-ai/
│
├── prisma/
│   ├── migrations/
│   ├── schema.prisma
│   └── seed.ts
│
├── public/
│
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   ├── conversations/
│   │   │   ├── evaluations/
│   │   │   ├── knowledge/
│   │   │   └── regression/
│   │   │
│   │   ├── dashboard/
│   │   ├── login/
│   │   ├── layout.tsx
│   │   └── page.tsx
│   │
│   ├── components/
│   │
│   ├── lib/
│   │   ├── __tests__/
│   │   ├── auth.ts
│   │   ├── prisma.ts
│   │   ├── qdrant.ts
│   │   ├── scoring.ts
│   │   └── ...
│   │
│   └── ...
│
├── docs/
│   └── architecture.md
│
├── docker-compose.yml
├── .env.example
├── .gitignore
├── next.config.ts
├── package.json
├── package-lock.json
├── prisma.config.ts
├── tsconfig.json
└── README.md
```

---

## Prerequisites

Install the following before starting:

- Node.js 22 or later.
- npm.
- Git.
- Docker Desktop.
- A MySQL-compatible database.
- A Qdrant instance.
- Google Gemini API key.

Recommended development environment:

- Visual Studio Code.
- Windows 10/11, macOS, or Linux.

---

## Local Installation

### 1. Clone the repository

```bash
git clone https://github.com/kishan-kumar-dev/qualimind-ai.git

cd qualimind-ai
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root.

Use `.env.example` as the reference.

```env
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/qualimind"

NEXTAUTH_SECRET="YOUR_RANDOM_SECRET"
NEXTAUTH_URL="http://localhost:3000"

AI_PROVIDER="mock"

GEMINI_API_KEY="YOUR_GEMINI_API_KEY"

QDRANT_URL="http://localhost:6333"
QDRANT_COLLECTION="qualimind_knowledge"

EMBEDDING_MODEL="gemini-embedding-001"
EMBEDDING_DIMENSIONS="768"

GEMINI_EVALUATION_MODEL="gemini-3.8-flash"
```

Replace placeholders with your actual local configuration.

Never commit `.env` or publish API keys and database passwords.

### 4. Start local infrastructure

Start the services defined in Docker Compose:

```bash
docker compose up -d
```

Check running containers:

```bash
docker compose ps
```

The local development configuration uses:

- MySQL: `localhost:3306`
- Qdrant: `localhost:6333`

### 5. Generate Prisma Client

```bash
npx prisma generate
```

### 6. Run database migrations

```bash
npx prisma migrate dev
```

### 7. Seed the database

```bash
npm run db:seed
```

The seed command uses the project's configured Prisma seed implementation.

### 8. Start the development server

```bash
npm run dev
```

Open:

http://localhost:3000

---

## Environment Variables

| Variable | Description |
|---|---|
| DATABASE_URL | MySQL-compatible database connection URL |
| NEXTAUTH_SECRET | Secret used by the application's authentication/session configuration |
| NEXTAUTH_URL | Application base URL |
| AI_PROVIDER | AI provider selection, such as mock or Gemini |
| GEMINI_API_KEY | Google Gemini API key |
| GEMINI_EVALUATION_MODEL | Gemini evaluation model identifier |
| QDRANT_URL | Qdrant server URL |
| QDRANT_API_KEY | Qdrant Cloud API key, when required |
| QDRANT_COLLECTION | Qdrant collection name |
| EMBEDDING_MODEL | Embedding model identifier |
| EMBEDDING_DIMENSIONS | Embedding vector dimensions |

### Local Development

Use local MySQL and Qdrant URLs.

### Production

Configure production credentials through the hosting provider's environment variable settings.

For TiDB Cloud:

- Use the TiDB public endpoint.
- Use the assigned port.
- Use the correct application database.
- Configure the required TLS certificate verification.
- Keep database credentials private.

For Qdrant Cloud:

- Use the HTTPS cluster endpoint.
- Configure the Qdrant API key.
- Keep the collection name consistent.

Do not reuse exposed or compromised credentials.

---

## Database Setup

QualiMind AI uses Prisma ORM with a MySQL-compatible database.

The Prisma schema defines the following major entities:

- Organization
- User
- Conversation
- KnowledgeDocument
- KnowledgeChunk
- QualityCriteriaConfig
- PromptVersion
- Evaluation
- HumanReview
- ModelConfiguration
- ReferenceDataset
- ReferenceScenario
- RegressionRun
- RegressionResult
- ModelPromotion

### Useful Prisma Commands

Generate Prisma Client:

```bash
npx prisma generate
```

Create a development migration:

```bash
npx prisma migrate dev
```

Apply existing migrations in production:

```bash
npx prisma migrate deploy
```

Open Prisma Studio:

```bash
npx prisma studio
```

Important: Use `prisma migrate deploy` for production deployments. Do not use `prisma migrate reset` against production data.

---

## Running the Application

Start the development server:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

Start the production server locally:

```bash
npm run start
```

Run TypeScript checks:

```bash
npm run typecheck
```

---

## Testing

QualiMind AI uses Vitest for automated testing.

Run the complete test suite:

```bash
npx vitest run
```

Run tests in watch mode:

```bash
npx vitest
```

Run TypeScript validation:

```bash
npx tsc --noEmit
```

### Current Automated Test Coverage

The project currently contains 62 automated tests across four test files.

| Test File | Tests |
|---|---:|
| regression-evaluator.test.ts | 20 |
| auth.test.ts | 14 |
| scoring.test.ts | 20 |
| tenant-isolation.test.ts | 8 |
| Total | 62 |

The test suite covers:

- Regression evaluator validation.
- Authentication and authorization behavior.
- Quality scoring calculations.
- Organization-level tenant isolation.

Run the tests before pushing changes or deploying.

---

## API Overview

The application exposes REST API endpoints through Next.js route handlers.

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Authenticate a user |
| POST | `/api/auth/logout` | End the current session |

### Conversations

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/conversations` | Retrieve conversations |
| POST | `/api/conversations` | Create a conversation |
| GET | `/api/conversations/[id]` | Retrieve conversation details |
| POST | `/api/conversations/import` | Import conversations |

### Evaluations

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/evaluations` | Retrieve evaluations |
| GET | `/api/evaluations/[conversationId]` | Retrieve conversation evaluation |
| POST | `/api/evaluations/[conversationId]/review` | Submit a human review |

### Knowledge Base

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/knowledge/import` | Import knowledge documents |
| POST | `/api/knowledge/search` | Search the knowledge base |

### Regression Testing

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/regression` | Retrieve regression runs |
| GET | `/api/regression/[id]` | Retrieve regression run details |
| GET | `/api/regression/options` | Retrieve regression configuration options |
| POST | `/api/regression/run` | Start a regression run |

All protected endpoints should be accessed using an authenticated session and the appropriate role permissions.

---

## AI Evaluation Workflow

The AI evaluation process follows this general workflow:

```text
Customer Support Conversation
             |
             v
       Input Validation
             |
             v
       Load Organization
             |
             v
       Retrieve Active Criteria
             |
             v
       Retrieve Knowledge Context
             |
             v
       Gemini AI Evaluation
             |
             v
       Validate AI Response
             |
             v
       Calculate Quality Score
             |
             v
       Identify Policy Violations
             |
             v
       Save Evaluation
             |
             v
       Human Review
             |
             v
       Final Quality Result
```

The evaluation process uses configurable criteria and weighted scoring to calculate an overall quality score.

Evaluation records also preserve information such as model identifiers, prompt versions, criteria versions, token usage, latency, and evidence snapshots.

---

## Regression Testing

Regression testing helps measure whether changes to AI models or evaluation configurations negatively affect evaluation quality.

### Workflow

1. Select a reference dataset.
2. Select an AI model configuration.
3. Execute evaluations against reference scenarios.
4. Compare actual results with expected outcomes.
5. Calculate regression metrics.
6. Evaluate configured promotion thresholds.
7. Record the regression result and promotion decision.

### Metrics

| Metric | Description |
|---|---|
| Accuracy | Overall classification correctness |
| Precision | Correct positive predictions among positive predictions |
| Recall | Correct positive predictions among actual positive cases |
| Agreement Rate | Agreement between expected and actual decisions |
| Score Deviation | Difference between expected and actual quality scores |
| True Positive | Correct positive classification |
| False Positive | Incorrect positive classification |
| True Negative | Correct negative classification |
| False Negative | Incorrect negative classification |

Model promotion should be governed by the configured regression gate rather than by model performance assumptions.

---

## Security and Tenant Isolation

Security is a core part of QualiMind AI.

The application implements:

- Session-based authentication.
- Password hashing.
- Role-based authorization.
- Organization-scoped data access.
- Request validation using Zod.
- Tenant isolation tests.
- Protected API routes.
- Environment-based secret management.

### Security Best Practices

- Never commit `.env` files.
- Never expose API keys in frontend code.
- Use strong session secrets.
- Validate incoming API requests.
- Enforce organization ownership on database queries.
- Apply least-privilege access.
- Use TLS for production database connections.
- Rotate credentials if they are exposed.

---

## Deployment

### Frontend and Application Hosting

The application is designed for deployment on Vercel.

Repository:

https://github.com/kishan-kumar-dev/qualimind-ai

Deployment steps:

1. Import the GitHub repository into Vercel.
2. Configure the project root directory as `./`.
3. Select Next.js as the framework.
4. Add the required production environment variables.
5. Verify database connectivity and TLS.
6. Ensure production migrations are applied.
7. Deploy the application.
8. Verify authentication, dashboard, database access, and API functionality.

### Production Services

| Service | Provider |
|---|---|
| Application Hosting | Vercel |
| Relational Database | TiDB Cloud Starter |
| Vector Database | Qdrant Cloud |
| AI and Embeddings | Google Gemini |
| Source Code | GitHub |

Production credentials must be stored in Vercel Environment Variables, not committed to the repository.

Deployment note: Long-running regression evaluations may exceed serverless function execution limits. A dedicated background worker and job queue should be used for reliable long-running production workloads.

---

## Future Improvements

Potential future enhancements include:

- Dedicated background job processing.
- Redis and BullMQ integration.
- Retry and cancellation support for long-running jobs.
- Real-time evaluation progress.
- Advanced analytics and reporting.
- More comprehensive integration tests.
- Additional AI model providers.
- Model comparison dashboards.
- Automated evaluation feedback loops.
- Advanced audit logging.
- Expanded observability and monitoring.

---

## Project Status

QualiMind AI is an actively developed project.

Current verified local checks:

- TypeScript validation.
- Automated test suite: 62 passing tests.
- Next.js production build.

Production deployment and cloud database integration require separate verification.

---

## Author

Kishan Modi

Full Stack Developer

- GitHub: https://github.com/kishan-kumar-dev
- Portfolio: https://kishan-modi-portfolio.vercel.app/

---

## License

This project was developed as a software engineering assignment.

All rights reserved unless a separate license is provided.
