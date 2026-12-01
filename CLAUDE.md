# Drawlead - Project Instructions

## 1. Project Overview
Drawlead is a multi-industry Business OS SaaS platform.
Each industry has its own OS, workflows, modules and features.
Shared business operations should use common reusable architecture wherever possible.

## 2. Tech Stack
- Frontend: Next.js 15 (App Router) + React 19, in apps/web
- Backend: NestJS, in apps/api
- Database: PostgreSQL
- ORM: Prisma
- Authentication: JWT
- Database Security: PostgreSQL Row Level Security (RLS)

## 3. Architecture Rules
- Understand the existing architecture before making changes.
- Reuse existing shared modules and components.
- Avoid duplicating existing functionality.
- Keep industry-specific functionality separate where appropriate.
- Preserve existing database relationships.
- Do not modify unrelated industry OS modules.
- Follow the existing coding style and folder structure.

## 4. Token Efficiency Rules
- Never read the entire project unless explicitly required.
- Never read the entire schema.prisma unnecessarily.
- Use targeted searches to locate relevant models, enums and services.
- Read only the necessary sections of large files.
- Do not repeatedly inspect files already understood.
- Avoid unnecessary terminal output.
- Do not perform repeated analysis without a reason.
- Do not use subagents unless the task benefits from them.

## 5. Before Starting Any Task
First:
1. Understand the requested feature or industry OS.
2. Search for existing implementations.
3. Identify the relevant database models and relationships.
4. Identify the backend modules and services involved.
5. Identify the frontend components involved.
6. List the exact files that need modification.
7. Explain the proposed changes before editing.

Do not modify files outside the required scope without explaining why.

## 6. Database Rules
- Use the existing Prisma architecture.
- Search for relevant models instead of reading the entire schema.
- Avoid unnecessary schema changes.
- Preserve existing relations, indexes and constraints.
- Review generated migrations before applying them.
- Never run destructive database commands without explicit approval.

## 7. New Industry OS Development
When creating a new industry OS:
1. Identify the industry requirements.
2. Separate shared features from industry-specific features.
3. Reuse common business operations.
4. Identify required database changes.
5. Identify required backend changes.
6. Identify required frontend changes.
7. Implement one phase at a time.
8. Test the affected functionality.

## 8. Development Workflow
- Make small, focused changes.
- Avoid unnecessary refactoring.
- Run relevant tests and type checks.
- Fix errors caused by your changes.
- Do not claim tests passed unless they were actually executed.

## 9. Final Response
After completing a task, report:
- What was implemented.
- Files created or modified.
- Database changes, if any.
- Tests performed and their results.
- Remaining tasks or known issues.