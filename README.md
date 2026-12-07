# QualiMind AI

### Support Quality Intelligence Platform

QualiMind AI is an AI-powered customer support quality intelligence platform designed to evaluate support conversations, measure agent performance, identify quality gaps, and improve customer support operations.

It combines AI-powered conversation evaluation with configurable quality criteria, weighted scoring, knowledge-base context, and regression testing.

## 🔗 Project Links

| Resource          | Link                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Live Application  | [QualiMind AI – Login](https://qualimind-ai.vercel.app/login)                                                               |
| Project Demo      | [Watch Project Demo on Google Drive](https://drive.google.com/file/d/11C-B5D3kjtsBsNaURW0Q1tvbdlstkGQn/view?usp=drive_link) |
| GitHub Repository | [kishan-kumar-dev/qualimind-ai](https://github.com/kishan-kumar-dev/qualimind-ai)                                           |

## 🚀 Key Features

### 1. Dashboard

- Centralized support quality overview.
- Access to conversations, evaluations, knowledge base, and regression testing.
- Organized workspace for support quality management.

### 2. Conversation Management

- View customer support conversations.
- Inspect conversation messages and details.
- Import conversations using CSV files.
- Organize customer interactions for evaluation.

### 3. AI-Powered Quality Evaluation

- Evaluate customer support conversations using Google Gemini.
- Analyze agent responses against defined quality criteria.
- Generate criterion-level evaluation results.
- Identify quality gaps and policy violations.
- Calculate weighted quality scores.
- Use deterministic scoring logic alongside AI-generated evaluation results.

### 4. Knowledge Base

- Import support policies and knowledge documents.
- Process documents into searchable chunks.
- Generate embeddings for semantic retrieval.
- Retrieve relevant policy context during evaluations.
- Use organization-specific knowledge to support evaluation accuracy.

### 5. Evaluation Management

- Review completed evaluations.
- Inspect criterion-level scores and feedback.
- Track evaluation results.
- Review evaluation details and quality outcomes.

### 6. Regression Testing

- Run evaluations against a reference dataset.
- Compare AI evaluation results with expected outcomes.
- Measure evaluation accuracy and consistency.
- Analyze precision, recall, and score deviation.
- Identify false positives and false negatives.
- Monitor model performance before making changes.

### 7. Authentication and Organization Security

- Protected application access.
- User authentication.
- Organization-aware data access.
- Role-based access checks.
- Tenant-specific knowledge retrieval.

## 🛠️ Technology Stack

| Category        | Technologies               |
| --------------- | -------------------------- |
| Frontend        | Next.js, React, TypeScript |
| Styling         | Tailwind CSS               |
| Backend         | Next.js API Routes         |
| Database        | TiDB Cloud / MySQL         |
| ORM             | Prisma                     |
| AI Integration  | Google Gemini API          |
| Vector Database | Qdrant Cloud               |
| Embeddings      | Google AI Embeddings       |
| Validation      | Zod                        |
| Testing         | Vitest                     |
| Deployment      | Vercel                     |
| Version Control | Git, GitHub                |

## 🏗️ Application Architecture

```text
                   QualiMind AI
                        |
              Next.js Application
                        |
          +-------------+-------------+
          |             |             |
       Frontend      API Routes   Authentication
          |             |             |
          +-------------+-------------+
                        |
                Business Logic
                        |
       +----------------+----------------+
       |                |                |
     Prisma          Gemini API       Qdrant
       |                |                |
    TiDB Cloud     AI Evaluation    Vector Search
       |                |                |
       +----------------+----------------+
                        |
              Evaluation Results
                        |
          +-------------+-------------+
          |             |             |
       Scoring       Reviews      Regression
```

## 📁 Project Structure

```text
qualimind-ai/
│
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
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
│   │   │   ├── conversations/
│   │   │   ├── evaluations/
│   │   │   ├── knowledge/
│   │   │   └── regression/
│   │   │
│   │   └── login/
│   │
│   ├── components/
│   │
│   └── lib/
│       ├── auth.ts
│       ├── default-criteria.ts
│       ├── default-prompt.ts
│       ├── embeddings.ts
│       ├── evaluation-schema.ts
│       ├── gemini-evaluator.ts
│       ├── prisma.ts
│       ├── qdrant.ts
│       ├── reference-dataset.ts
│       └── scoring.ts
│
├── public/
├── .env.example
├── next.config.ts
├── package.json
├── prisma.config.ts
├── tsconfig.json
└── README.md
```

_The structure above highlights the main application areas; additional files and components are included in the repository._

## 💻 Getting Started

Follow these instructions to run QualiMind AI locally.

### Prerequisites

Install the following:

- Node.js
- npm
- Git
- TiDB Cloud or a compatible MySQL database
- Google Gemini API key
- Qdrant Cloud account and API credentials

### 1. Clone the Repository

```bash
git clone https://github.com/kishan-kumar-dev/qualimind-ai.git
```

### 2. Navigate to the Project

```bash
cd qualimind-ai
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root.

Use `.env.example` as the reference for the required variable names.

Configure your database, Gemini API, Qdrant, and authentication credentials.

Example of the main configuration categories:

```env
DATABASE_URL="your_database_connection_string"

GEMINI_API_KEY="your_gemini_api_key"

GEMINI_EVALUATION_MODEL="your_gemini_model"

QDRANT_URL="your_qdrant_url"

QDRANT_API_KEY="your_qdrant_api_key"
```

Add any other variables required by `.env.example`.

Important: Never commit `.env`, API keys, passwords, or private credentials to GitHub.

### 5. Generate Prisma Client

```bash
npx prisma generate
```

### 6. Run Database Migrations

For an existing production database:

```bash
npx prisma migrate deploy
```

For local development when creating migrations:

```bash
npx prisma migrate dev
```

### 7. Seed the Database

```bash
npx prisma db seed
```

### 8. Start the Development Server

```bash
npm run dev
```

Open the application:

```text
http://localhost:3000
```

## 🧪 Testing

### TypeScript Validation

```bash
npx tsc --noEmit
```

### Run Unit Tests

```bash
npx vitest run
```

### Production Build

```bash
npm run build
```

The production build validates compilation, TypeScript, and Next.js page generation.

## ☁️ Deployment

QualiMind AI is deployed using Vercel.

Live Application:

[https://qualimind-ai.vercel.app/login](https://qualimind-ai.vercel.app/login)

To deploy your own instance:

1. Push the project to GitHub.
2. Import the repository into Vercel.
3. Configure the required environment variables in Vercel Project Settings.
4. Connect your production database and Qdrant collection.
5. Deploy the application.
6. Verify the application and API endpoints.

Make sure production environment variables are configured separately from your local `.env` file.

## 🔐 Security Considerations

- Keep API keys and database credentials private.
- Use environment variables for sensitive configuration.
- Apply organization-level access checks to protected resources.
- Validate incoming API data.
- Restrict knowledge retrieval to the appropriate organization.
- Never expose private credentials in frontend code or public repositories.

## 🎯 Project Objective

The objective of QualiMind AI is to make customer support quality evaluation more consistent, measurable, and intelligent.

By combining AI-powered analysis, structured scoring, policy-based knowledge retrieval, and regression testing, the platform helps organizations understand support quality and identify opportunities for improvement.

## 👨‍💻 Developer

Kishan Modi

Full Stack Developer

- GitHub: [kishan-kumar-dev](https://github.com/kishan-kumar-dev)
- Project: [QualiMind AI](https://qualimind-ai.vercel.app/login)

---

QualiMind AI — Support Quality Intelligence

_Making customer support quality measurable with AI._
