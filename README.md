# QualiMind AI

AI-Powered Conversation Quality Evaluation & Regression Testing Platform

QualiMind AI is a multi-tenant quality assurance platform that evaluates customer-support conversations using AI, company policies, configurable quality criteria, and human review.

The platform helps organizations measure agent performance, identify policy violations, verify AI-generated evaluations, and test whether changes to AI models or prompts reduce evaluation quality.

---

## 1. Project Overview

Customer-support teams handle conversations across chat, email, and phone channels. Manually reviewing every conversation is time-consuming and inconsistent.

QualiMind AI addresses this problem through:

- AI-powered conversation evaluation.
- Policy-aware knowledge retrieval (RAG).
- Configurable weighted quality criteria.
- Human review and score correction.
- Model and prompt comparison.
- Reference-dataset regression testing.
- Model promotion gates.
- Organization-level data isolation.
- Role-based API access control.
- Evaluation metrics and reporting.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js API Routes, Node.js |
| Database | MySQL 8.4 |
| ORM | Prisma 6 |
| Vector Database | Qdrant |
| AI Provider | Google Gemini |
| Validation | Zod |
| Charts | Recharts |
| State Management | Zustand |
| Testing | Vitest |
| Containerization | Docker Compose |

## 3. Architecture

```text
                 USER
                   |
                   v
          Next.js Application
          React + TypeScript
                   |
                   v
             API Layer
          Authentication
          RBAC + Validation
                   |
          +--------+---------+
          |                  |
          v                  v
      MySQL Database       Qdrant
      Prisma ORM           Vector Search
          |                  |
          |                  |
          +--------+---------+
                   |
                   v
             Evaluation
              Pipeline
                   |
                   v
              Gemini AI
                   |
                   v
          Structured AI Results
                   |
                   v
         Deterministic Scoring
                   |
          +--------+---------+
          |                  |
          v                  v
      Human Review       Analytics
          |                  |
          +--------+---------+
                   |
                   v
           Regression Testing
                   |
                   v
          Model Promotion Gate
```

### Architecture principles

- MySQL stores application and evaluation data.
- Qdrant stores and searches knowledge embeddings.
- Gemini generates evaluation suggestions and supporting evidence.
- The backend calculates weighted scores deterministically.
- Organization IDs are used to scope tenant-owned records.
- AI evaluations and human reviews are preserved separately.

## 4. User Roles

The platform supports five roles:

| Role | Responsibilities |
|---|---|
| Super Admin | Platform-level administration |
| Organization Admin | Organization and user administration |
| Quality Manager | Quality configuration, evaluation management, regression testing |
| Reviewer | Human review and evaluation correction |
| Support Agent | Customer conversation access and permitted imports |

API endpoints enforce role permissions and organization-level access.

## 5. Main Features

### Conversation Management

- Import conversation files.
- Support JSON, CSV, and TXT formats.
- Handle chat, email, and call conversations.
- Preserve conversation messages and metadata.
- View conversation history and evaluation results.

### AI Evaluation

- Evaluate conversations using Google Gemini.
- Apply configurable quality criteria.
- Generate criterion-level scores and explanations.
- Identify supporting evidence.
- Evaluate compliance against supplied policy context.
- Calculate final weighted scores in the backend.

### Knowledge Base and RAG

- Store organizational policy and knowledge documents.
- Generate embeddings.
- Perform semantic retrieval using Qdrant.
- Use retrieved policy evidence during evaluation.
- Scope retrieval by organization.

### Human Review

- Accept AI evaluations.
- Override AI scores with criterion corrections.
- Escalate evaluations.
- Preserve original AI evaluation results.
- Store reviewer decisions and notes.

### Regression Testing

- Maintain reference evaluation datasets.
- Compare AI results with expected outcomes.
- Calculate accuracy, precision, recall, agreement, and score deviation.
- Record execution errors and model performance.
- Apply configurable promotion thresholds.
- Prevent promotion when regression requirements fail.

### Analytics

- Conversation and evaluation statistics.
- Evaluation pass rates.
- Human review information.
- Regression results and promotion-gate metrics.

## 6. Project Structure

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
│   │   │   ├── conversations/
│   │   │   ├── evaluations/
│   │   │   ├── knowledge/
│   │   │   └── regression/
│   │   │
│   │   ├── dashboard/
│   │   └── ...
│   │
│   ├── components/
│   │
│   └── lib/
│       ├── __tests__/
│       ├── auth.ts
│       ├── scoring.ts
│       ├── gemini-evaluator.ts
│       ├── regression-evaluator.ts
│       ├── regression-runner.ts
│       └── reference-dataset.ts
│
├── .env.example
├── .gitignore
├── docker-compose.yml
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

## 7. Prerequisites

Install the following:

- Node.js 22 or later
- npm
- Docker Desktop
- Git
- Google Gemini API key

## 8. Environment Configuration

Create a `.env` file in the project root.

Use `.env.example` as the template.

Example:

```dotenv
DATABASE_URL="mysql://qualimind_user:qualimind_password123@localhost:3306/qualimind"

NEXTAUTH_SECRET="replace-with-a-long-random-secret"
NEXTAUTH_URL="http://localhost:3000"

AI_PROVIDER="mock"
GEMINI_API_KEY=""

QDRANT_URL="http://localhost:6333"
QDRANT_COLLECTION="qualimind_knowledge"

EMBEDDING_MODEL="gemini-embedding-001"
EMBEDDING_DIMENSIONS="768"
```

Replace the example values with your own local configuration.

Security: Never commit `.env` or real API keys to GitHub.

## 9. Installation and Setup

Clone the repository:

```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/qualimind-ai.git
cd qualimind-ai
```

Install dependencies:

```bash
npm install
```

Start MySQL and Qdrant:

```bash
docker compose up -d
```

Generate Prisma Client:

```bash
npx prisma generate
```

Apply database migrations:

```bash
npx prisma migrate dev
```

Run the seed script if configured:

```bash
npx prisma db seed
```

Start the application:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## 10. Testing

Run all automated tests:

```bash
npx vitest run
```

Run TypeScript checks:

```bash
npx tsc --noEmit
```

Create a production build:

```bash
npm run build
```

The project includes automated tests for:

- Deterministic weighted scoring.
- Authentication and session handling.
- API tenant isolation.

Additional integration and feature-specific tests should be run as those components are completed.

## 11. Reference Dataset and Regression Testing

The project includes a reference dataset containing 20 evaluation scenarios.

The scenarios cover examples such as:

- Correct refund handling.
- Refund policy violations.
- Identity verification.
- Customer empathy.
- Incorrect information.
- Unsupported delivery guarantees.
- Unauthorized account information disclosure.
- Incomplete conversation evidence.

Regression testing compares AI-generated results with expected reference outcomes.

The promotion gate evaluates configured quality thresholds before a model can be considered for promotion.

## 12. Security

The application incorporates the following security measures:

- HMAC-signed session authentication.
- HTTP-only session cookies.
- Role-based API authorization.
- Organization-scoped database queries.
- Tenant-aware knowledge retrieval.
- Request validation using Zod.
- Structured AI response validation.
- Evidence validation against source content.
- Protection against cross-organization conversation access.

## 13. Current Development Status

QualiMind AI is being developed as a full-stack AI quality assurance assignment.

Core areas include authentication, conversation management, AI evaluation, knowledge retrieval, human review, and regression testing.

Some production-readiness areas, such as background job processing, broader integration testing, and complete deployment workflows, may require further implementation and verification.

## 14. Future Improvements

- Redis and BullMQ-based background workers.
- Advanced batch evaluation.
- Evaluation cancellation and recovery.
- More extensive integration and end-to-end tests.
- Advanced model comparison and cost analytics.
- Production deployment and monitoring.

## 15. Author

Kishan Modi

GitHub: https://github.com/kishan-kumar-dev

Portfolio: https://kishan-modi-portfolio.vercel.app/

---

QualiMind AI — Making AI-powered quality assurance measurable, explainable, and reliable.
