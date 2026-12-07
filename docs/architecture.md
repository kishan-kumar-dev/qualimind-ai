# QualiMind AI – System Architecture

## 1. Architecture Diagram

```mermaid
flowchart TB
    USER["Platform Users<br/>Super Admin · Org Admin · Quality Manager · Reviewer · Support Agent"]

    subgraph FRONTEND["Presentation Layer"]
        NEXT["Next.js 16 · React · TypeScript"]
        DASH["Dashboard and Analytics"]
        CONV["Conversation Management"]
        KBUI["Knowledge Base"]
        EVALUI["Evaluation and Human Review"]
        REGUI["Regression Testing"]

        NEXT --> DASH
        NEXT --> CONV
        NEXT --> KBUI
        NEXT --> EVALUI
        NEXT --> REGUI
    end

    subgraph API["Application and API Layer"]
        ROUTES["Next.js API Routes"]
        AUTH["HMAC Session Authentication"]
        RBAC["Role-Based Access Control"]
        TENANT["Organization-Level Isolation"]
        IMPORT["Conversation Import"]
        ORCHESTRATOR["Evaluation Orchestrator"]
        REVIEW["Human Review Workflow"]
        REGRESSION["Regression Runner"]
    end

    subgraph AI["AI and Retrieval Layer"]
        EMBED["Gemini Embeddings"]
        QDRANT["Qdrant Semantic Search"]
        CONTEXT["Policy Evidence Retrieval"]
        GEMINI["Gemini Evaluation Model"]
        VALIDATE["Zod Response Validation"]
        SCORING["Deterministic Weighted Scoring"]
    end

    subgraph STORAGE["Persistence Layer"]
        MYSQL[("MySQL 8.4")]
        PRISMA["Prisma ORM"]
    end

    USER --> NEXT
    NEXT --> ROUTES
    ROUTES --> AUTH
    AUTH --> RBAC
    RBAC --> TENANT

    TENANT --> IMPORT
    TENANT --> ORCHESTRATOR
    TENANT --> REVIEW
    TENANT --> REGRESSION

    IMPORT --> PRISMA
    ORCHESTRATOR --> CONTEXT
    EMBED --> QDRANT
    CONTEXT <--> QDRANT
    CONTEXT --> GEMINI
    GEMINI --> VALIDATE
    VALIDATE --> SCORING
    SCORING --> PRISMA
    REVIEW --> PRISMA
    REGRESSION --> GEMINI
    REGRESSION --> SCORING

    PRISMA <--> MYSQL
```

## 2. Evaluation Workflow

1. An authorized user imports a customer-support conversation.
2. The backend validates the request and organization ownership.
3. The evaluation orchestrator retrieves relevant policy evidence.
4. Gemini evaluates the conversation against configured quality criteria.
5. Zod validates the structured AI response.
6. The scoring engine calculates the weighted score deterministically.
7. The result is saved in MySQL.
8. An authorized reviewer can accept, override, or escalate the evaluation.

## 3. Regression Testing Workflow

1. Load an organization-owned reference dataset.
2. Validate expected scenarios and policy context.
3. Execute evaluations using the selected model configuration.
4. Compare actual results with expected outcomes.
5. Calculate accuracy, precision, recall, agreement, and score deviation.
6. Evaluate configured promotion thresholds.
7. Record whether the model passes or fails the promotion gate.

## 4. Technology Responsibilities

| Component | Responsibility |
|---|---|
| Next.js | Frontend and API routes |
| TypeScript | Application type safety |
| MySQL | Relational application data |
| Prisma | Database access and migrations |
| Qdrant | Vector storage and semantic retrieval |
| Gemini | Embeddings and AI evaluation |
| Zod | Request and AI response validation |
| Vitest | Automated unit and API tests |
| Docker Compose | Local database and vector services |

## 5. Architecture and Security Principles

- Organization-scoped data access.
- API-level role authorization.
- Tenant-filtered knowledge retrieval.
- Deterministic application-side scoring.
- Separate AI evaluation and human review records.
- Reference-based model regression testing.
- Promotion decisions based on configured quality thresholds.

Note: Redis/BullMQ workers and production deployment infrastructure are planned improvements, not represented as currently implemented components.