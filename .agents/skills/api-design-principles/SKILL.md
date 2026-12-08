---
name: api-design-principles
description: "Design REST/GraphQL APIs, module boundaries, type contracts, and versioning. Use when designing endpoints, reviewing API specs, or setting interface standards."
disable-model-invocation: true
---

# API Design Principles

Master REST and GraphQL API design principles to build intuitive, scalable, and maintainable APIs that delight developers and stand the test of time.

## Use this skill when

- Designing new REST or GraphQL APIs
- Refactoring existing APIs for better usability
- Establishing API design standards for your team
- Reviewing API specifications before implementation
- Migrating between API paradigms (REST to GraphQL, etc.)
- Creating developer-friendly API documentation
- Optimizing APIs for specific use cases (mobile, third-party integrations)

## Do not use this skill when

- You only need implementation guidance for a specific framework
- You are doing infrastructure-only work without API contracts
- You cannot change or version public interfaces

## Instructions

1. Define consumers, use cases, and constraints.
2. Choose API style and model resources or types.
3. Specify errors, versioning, pagination, and auth strategy.
4. Validate with examples and review for consistency.

Refer to `resources/implementation-playbook.md` for detailed patterns, checklists, and templates.

## Interface Stability & Idempotency Rules

- **Hyrum's Law:** With enough consumers, every observable behavior (ordering, error text, timing, undocumented quirks) becomes a de facto contract. Expose only intentional behavior, avoid leaking internals, and pair breaking removals with `deprecation-and-migration`.
- **One-Version Rule:** Extend interfaces additively (optional fields) rather than forking concurrent incompatible versions that cause diamond-dependency conflicts.
- **Boundary Validation Only:** Validate untrusted payloads (HTTP requests, forms, third-party API responses, env config) once at system edges; trust typed contracts internally.
- **Idempotency-Key Pattern (State-Changing Writes):**
  - Derive the key from the *intent* (`Idempotency-Key` header or immutable event/order ID), never per-attempt (`randomUUID()`, `Date.now()`).
  - Claim atomically via a unique constraint (`INSERT ... ON CONFLICT`) rather than check-then-act `SELECT` + `INSERT` (prevents TOCTOU double-charges).
  - Hash the request payload: reject same-key + different-body with `422 IDEMPOTENCY_KEY_REUSED`.
  - Choose an explicit in-flight duplicate response (`409 Conflict`, bounded wait, or `202` + status URL) and record intent before calling external providers (handling the *unknown* timeout state).
  - Set key retention longer than the longest retry/DLQ replay or dispute window.

## Resources

- `resources/implementation-playbook.md` for detailed patterns, checklists, and templates.
