# TenantFlow — Multi-Tenant SaaS & RBAC Platform

A production-style **Multi-Tenant SaaS Workspace & Role-Based Access Control (RBAC)** platform built with **Next.js, TypeScript, Tailwind CSS, JWT (`jose`), and SQLite (`node:sqlite`)**.

## Key Features
- **Multi-Tenant Workspace Isolation**: Users can belong to multiple workspaces and switch tenants seamlessly.
- **Granular RBAC Permission Matrix**: `OWNER`, `ADMIN`, `MEMBER`, and `VIEWER` roles enforced on every API route and UI action.
- **1-Click Demo Accounts**: Test `Owner`, `Admin`, and `Viewer` permissions immediately without manual signup.
- **HMAC-SHA256 Signed Webhooks**: Register webhook endpoints, dispatch events, and inspect HTTP status codes and latency in delivery logs.
- **SHA-256 Hashed API Keys**: Generate scoped API keys where raw secrets are shown once and stored hashed.
- **Immutable Audit Log**: Tracks workspace actions (`PROJECT_CREATED`, `MEMBER_INVITED`, `API_KEY_CREATED`, `WEBHOOK_TEST_DISPATCHED`).

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.
