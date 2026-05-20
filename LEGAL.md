# Comie Privacy Policy and Terms of Service

Effective date: May 20, 2026

This document describes the privacy practices and service terms for Comie ("Comie," "we," "us," or "our"), a developer tool that lets users connect AI/MCP clients to production data sources and developer services through read-only integrations.

> This document is a practical legal draft based on the current codebase. Have counsel review it before public launch, especially for your operating company name, jurisdiction, refund policy, data-processing obligations, and contact address.

---

## Privacy Policy

### 1. What Comie does

Comie provides a hosted web app and MCP server that help developers give AI tools safe, scoped production context. Users can select integrations such as PostgreSQL, MySQL, Redis, MongoDB, Convex, PostHog, Sentry, Railway, and Google Cloud Logging, generate a workspace MCP token, and install configuration into clients such as Claude Code, Cursor, Codex, OpenCode, or a generic MCP client.

Comie is designed around read-only access. The hosted app generates MCP access tokens and setup instructions. Customer-owned provider credentials are intended to stay in the user's local MCP client configuration and be passed to Comie request-by-request in headers.

### 2. Information we collect

We collect the following categories of information:

- **Account information:** email address, name, profile image, authentication identifiers, email verification status, sign-in metadata, organization/workspace membership, and related authentication profile/session metadata supplied by Clerk.
- **Workspace information:** workspace name, selected integrations, onboarding/setup state, membership role/status, generated MCP token prefix, token hash, enabled integrations, token creation/last-used metadata, and audit events.
- **Usage and billing information:** MCP request counts, token/workspace usage, free-trial status, billing plan/status, checkout session identifiers, Dodo customer/subscription/product identifiers, and billing webhook event status.
- **Support and email information:** welcome/subscription email delivery metadata, email send attempts, Resend message identifiers, and delivery error summaries when sending fails.
- **Product analytics:** sanitized pageviews and in-app events such as integration selection, install-client selection, token issuance, copy/reveal actions, and MCP request/tool execution metadata.
- **Technical information:** request method, status, latency, enabled integration names, inferred MCP client family, cache status, service health, and operational logs needed to run the service.

### 3. Customer provider credentials and production data

Comie supports request-scoped provider credentials for databases and third-party developer tools. These may include database URLs, API keys, OAuth access tokens, service account credentials, or similar secrets passed in MCP request headers.

For hosted SaaS usage, Comie is designed so these provider credentials are not stored in the Comie web app database. They are processed in memory to serve the MCP request and call the selected provider APIs. The generated install config stores such credentials locally in your chosen MCP client environment.

Comie tools may retrieve customer production data from connected services, such as database query results, cache values, logs, Sentry events, PostHog query results, Railway metadata/logs, Convex table data, or Google Cloud logs. Comie does not intentionally store raw query text, query results, tool arguments, tool outputs, provider credential headers, or MCP token values in product analytics. Tool outputs and logs are subject to secret-redaction safeguards, but users should still avoid granting access to data they do not want processed by Comie or their AI client.

### 4. How we use information

We use information to:

- provide, secure, authenticate, and operate Comie;
- create and manage user accounts, workspaces, memberships, MCP tokens, and integration setup state;
- verify MCP tokens and enforce usage limits, including the free 50-request trial and paid unlimited plan;
- process subscription checkout and billing status;
- send transactional emails such as welcome and subscription activation messages;
- understand product activation, reliability, performance, and retention through sanitized analytics;
- detect abuse, troubleshoot errors, improve the product, and maintain service security;
- comply with legal obligations and enforce our terms.

### 5. Third-party processors and services

Comie currently uses or integrates with the following third-party services:

- **Clerk** for authentication and user identity.
- **Convex** for application backend/database, HTTP webhooks, and workspace data.
- **PostHog** for sanitized web-app and MCP-server product analytics when enabled.
- **Dodo Payments** for checkout, subscription, and billing events.
- **Resend** for transactional email.
- **Customer-selected providers** such as PostgreSQL, MySQL, Redis, MongoDB, Convex, PostHog, Sentry, Railway, and Google Cloud Logging when users configure those integrations.
- **Hosting/infrastructure providers** used to deploy the web app and MCP server.

These services may process information according to their own terms and privacy policies.

### 6. Analytics safeguards

The codebase disables broad browser autocapture, pageleave capture, rage-click capture, and session recording by default. It masks text and personal data properties and uses redaction patterns for tokens, secrets, authorization headers, API keys, passwords, credentials, DSNs, MCP tokens, and common credential URLs.

MCP analytics records high-level usage metadata such as request status, latency, enabled integration names, MCP client family, tool name, integration, duration, and success. It does not intentionally capture authorization headers, provider credential headers, MCP token values, tool arguments, query text, query results, raw user-agent strings, or raw tool outputs.

### 7. Data sharing

We do not sell personal information. We may share information:

- with service providers that help operate Comie;
- with customer-selected providers as necessary to complete integration requests;
- within your workspace according to membership permissions;
- if required by law, legal process, or to protect rights, safety, and security;
- in connection with a merger, acquisition, financing, or sale of assets, subject to appropriate safeguards.

### 8. Security

Comie uses security-oriented design choices including bearer-token authentication for MCP requests, hashed storage of generated MCP token secrets, request-scoped integration credentials, read-only tool policies, query limits, timeouts, explicit command allowlists, and secret redaction. No system is completely secure. You are responsible for using least-privilege, read-only provider credentials and protecting local MCP client configuration files.

### 9. Retention

We retain account, workspace, billing, usage, token metadata, audit, and email records for as long as needed to provide the service, comply with legal obligations, resolve disputes, enforce agreements, and maintain security. Generated MCP token secrets are shown once and only a hash is stored. Billing and webhook records may be retained as needed for accounting, fraud prevention, and audit purposes.

### 10. Your choices and rights

Depending on your location, you may have rights to access, correct, delete, export, or object to processing of personal information. You may stop using Comie, revoke local provider credentials, revoke generated MCP tokens if that feature is available, or ask us to delete your account/workspace data subject to legal and operational retention requirements.

To make a privacy request, contact us at **hello@comie.dev**.

### 11. International transfers

Comie and its service providers may process information in countries other than where you live. By using Comie, you understand that information may be transferred to and processed in those locations according to applicable law.

### 12. Children

Comie is not intended for children under 13, or the minimum age required in your jurisdiction. Do not use Comie if you are not legally permitted to agree to these terms.

### 13. Changes to this Privacy Policy

We may update this Privacy Policy from time to time. If we make material changes, we will update the effective date and may provide additional notice through the app or email.

---

## Terms of Service

### 1. Acceptance

By accessing or using Comie, you agree to these Terms of Service. If you use Comie on behalf of a company or organization, you represent that you have authority to bind that organization, and "you" includes that organization.

### 2. The service

Comie is a developer tool that exposes read-only MCP tools for selected databases, logs, analytics, error tracking, hosting, and developer platforms. Comie helps AI clients inspect production context for debugging, analytics, and operational questions.

Comie does not guarantee that every integration, provider API, MCP client, or query will work in every environment. Integrations may change, be rate-limited, or become unavailable due to provider changes or outages.

### 3. Accounts and workspaces

You must provide accurate account information and keep access to your email, Clerk session, and workspace secure. You are responsible for all activity under your account, workspace, generated MCP tokens, and local MCP client configurations.

### 4. Credentials and permissions

You are responsible for the credentials you provide to Comie or configure in your MCP client. You must only connect systems and data that you are authorized to access. You should use least-privilege, read-only credentials, read replicas, scoped API keys, network allowlists, and provider-side access controls wherever possible.

Although Comie is designed to expose read-only tools and block write operations, you acknowledge that provider permissions, credentials, queries, logs, and data may still expose sensitive information. You are responsible for reviewing outputs before sharing them with AI models, teammates, or external systems.

### 5. Acceptable use

You agree not to:

- use Comie to access systems, accounts, data, or services without authorization;
- use Comie for unlawful, harmful, abusive, or fraudulent activity;
- attempt to bypass authentication, billing limits, rate limits, security controls, or read-only restrictions;
- provide credentials with broader permissions than necessary when safer scoped credentials are available;
- upload or transmit malware, exploit code, or content that infringes others' rights;
- interfere with service operation, infrastructure, or other users;
- reverse engineer, scrape, resell, or abuse Comie except as permitted by law or written agreement.

### 6. Customer data and AI clients

Your use of Comie may cause production data from your connected services to be sent to your MCP client and potentially to the AI provider used by that client. Comie does not control third-party AI clients or model providers. You are responsible for configuring those tools, reviewing their privacy/security settings, and ensuring your use complies with your obligations.

### 7. Plans, billing, and payment

Comie currently provides a free usage allowance of 50 MCP requests per workspace. A premium plan provides unlimited MCP access for **$14.99/month** while the subscription is active. Billing is handled by Dodo Payments. Taxes, currency conversion, payment-method requirements, and receipts may be handled by Dodo or other payment providers.

If your free allowance is exhausted and you do not have an active premium subscription, MCP requests may be blocked until you upgrade. If a subscription is cancelled, expires, fails, or is otherwise not active, premium access may end and the workspace may return to free-plan limits.

Unless a separate written policy says otherwise, subscription fees are non-refundable except where required by law.

### 8. Beta and changes

Comie may be in active development. We may add, change, suspend, or remove features, integrations, limits, plans, and pricing. We may also update the MCP server, tool schemas, safety policies, and provider support as needed.

### 9. Availability and support

We aim to provide a reliable service, but Comie is provided without any uptime guarantee unless separately agreed in writing. We may suspend access for maintenance, security, abuse prevention, provider outages, billing issues, legal requirements, or operational reasons.

### 10. Intellectual property

Comie, including its software, design, branding, documentation, and service content, is owned by us or our licensors. These Terms do not transfer ownership of Comie to you. You retain rights to your data and credentials. You grant us the limited rights needed to process your data to provide, secure, troubleshoot, and improve the service.

### 11. Feedback

If you provide feedback, suggestions, or ideas, you grant us permission to use them without restriction or compensation.

### 12. Disclaimers

Comie is provided "as is" and "as available." To the maximum extent permitted by law, we disclaim all warranties, express or implied, including merchantability, fitness for a particular purpose, non-infringement, accuracy, availability, and security.

Comie is a tool for developers and is not a substitute for professional judgment, security review, incident response process, backups, access controls, or provider-side permissions. AI-generated outputs may be incomplete, inaccurate, or unsafe. You are responsible for verifying outputs and actions taken based on them.

### 13. Limitation of liability

To the maximum extent permitted by law, Comie and its operators will not be liable for indirect, incidental, special, consequential, exemplary, or punitive damages; lost profits; lost revenue; lost data; business interruption; security incidents caused by your credentials or configuration; or damages arising from third-party providers or AI clients.

To the maximum extent permitted by law, our total liability for all claims related to Comie will not exceed the amounts you paid to Comie in the three months before the event giving rise to the claim, or USD $100 if you have not paid Comie.

### 14. Indemnification

You agree to defend, indemnify, and hold harmless Comie and its operators from claims, damages, liabilities, costs, and expenses arising from your use of Comie, your credentials or connected systems, your violation of these Terms, your violation of law, or your infringement of third-party rights.

### 15. Termination

You may stop using Comie at any time. We may suspend or terminate access if you violate these Terms, create risk for Comie or others, fail to pay fees, or if continued service would be unlawful or commercially impractical. Upon termination, your right to use Comie ends, but provisions intended to survive will continue.

### 16. Governing law and disputes

The governing law and dispute forum should be completed based on the legal entity operating Comie. Until replaced by a formal agreement, these Terms are governed by the laws applicable to the Comie operator, without regard to conflict-of-law rules.

### 17. Changes to these Terms

We may update these Terms from time to time. If changes are material, we will provide reasonable notice through the app, email, or by updating the effective date. Continued use after changes become effective means you accept the updated Terms.

### 18. Contact

Questions about these Terms or the Privacy Policy can be sent to **hello@comie.dev**.
