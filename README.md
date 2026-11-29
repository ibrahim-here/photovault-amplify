# PhotoVault – Serverless photo gallery on AWS Amplify (Gen 2)

Final project for **Introduction to Cloud Computing (Fall 2026, FAST-NU Lahore)**.

## Features → AWS services

| Requirement            | Implementation                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google sign-in         | Amazon Cognito User Pool + Google identity provider (Hosted UI / OAuth 2.0) – `amplify/auth/resource.ts`                                                  |
| Groups + default group | Cognito groups `Admins`, `Users`; **Post Confirmation Lambda** adds every new user to `Users` – `amplify/auth/post-confirmation/`                         |
| GraphQL API            | AWS AppSync + DynamoDB `Photo` model, all operations require a Cognito token (owner / authenticated read / Admins) – `amplify/data/resource.ts`           |
| REST API               | Amazon API Gateway → Lambda. `GET /health` (public), `GET /me` and `GET /admin` protected by a **Cognito User Pool authorizer** – `amplify/backend.ts`    |
| Storage                | Amazon S3 – users upload to `photos/{identityId}/*`, all signed-in users can view – `amplify/storage/resource.ts`                                         |
| Monitoring             | Amazon CloudWatch Logs (structured Lambda logs), dashboard `PhotoVault-Monitoring`, alarms `PhotoVault-RestLambda-Errors` and `PhotoVault-ApiGateway-4XX` |
| CI/CD                  | AWS Amplify Hosting connected to this repo – every push to `main` builds and deploys backend + frontend (`amplify.yml`)                                   |
| Pipeline checks        | GitHub Actions `.github/workflows/ci.yml`: ESLint, Prettier, Gitleaks, CodeQL, Snyk                                                                       |

## Request flow

Browser (React on Amplify Hosting / CloudFront) → Cognito (Google federation) → JWT →
AppSync (GraphQL) → DynamoDB · API Gateway (REST, Cognito authorizer) → Lambda ·
S3 (pictures via Cognito Identity Pool credentials) → CloudWatch (logs, metrics, dashboard, alarms).

## Run locally

```bash
npm ci
npx ampx sandbox          # needs AWS credentials + secrets GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
npm run dev
```

## Secrets (never committed)

- Amplify: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Amplify console → Hosting → Secrets)
- GitHub Actions: `SNYK_TOKEN`
