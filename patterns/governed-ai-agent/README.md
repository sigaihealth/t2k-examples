# Governed AI agent: evidence before action

**Executable reference pattern — synthetic, offline, read-only.** A maintenance knowledge assistant answers a narrow question: *Which approved manual is associated with work order WO-17?* The application reports a reviewed reference, not instructions for operating machinery or approval to perform maintenance.

This illustrates where an AI planner could fit; the included **deterministic mock planner** implements two finite question patterns. There is no LLM, prompt execution, secret, API key, live connector, or real writer. Every answer or proposal is marked `not_authorized`. The host, not the model, owns identity, purpose, authorized data, query programs, and tool policy.

## Architecture

```mermaid
flowchart LR
  A["Application / user question"] --> P["Mock planner — finite intent + arguments"]
  P --> G["Host policy gate — trusted identity + purpose + scope"]
  G -->|allowed read| S["Host-bound accepted snapshot + source references"]
  S --> C["Actual T2K Core 0.10 typed graph function"]
  C --> R["Scoped result or abstain"]
  R -->|unique supported row| O["Actual T2K Core bounded OWL association proof"]
  O --> V["Citations + replayable evidence receipt"]
  G -->|unsupported / denied| D["No tool execution"]
  G -->|write proposal| H["Human review only; no writer"]
  V --> A
```

Production adaptation: an authorized connector would load a read-scoped, versioned view (SQL, graph, document or other store). The host authenticates the caller, pinpoints purpose and data entitlement, constrains query/tool schemas, binds the exact snapshot and only then executes a known program. A real agent framework or LLM can propose a tool call but **cannot supply arbitrary query code, grant itself a role, choose credentials, bypass stale evidence, or perform an action**. A separately authorized write-capable service would require a new human decision and audited transaction; it is not included.

The local tool interface is an ordinary JavaScript adapter, not a live MCP server. This pattern calls the published `@t2kai/core@0.10.0` compiler, experimental typed reasoning runtime and bounded OWL lineage APIs. It does not claim integration or compatibility with the separately released `@t2kai/mcp@0.5.0` (that version pins Core 0.8.0), nor does it execute model-driven planning. In a real implementation introduce a separately tested MCP/tool adapter at the policy boundary, with least privilege, typed inputs, explicit error/timeout handling, and no credentials or action capabilities exposed to the model.

## Run

From the enclosing public examples repository root:

```sh
npm ci
node patterns/governed-ai-agent/run.mjs
node --test patterns/governed-ai-agent/agent.test.mjs
```

Or pass the finite proposal question:

```sh
node patterns/governed-ai-agent/run.mjs 'Propose a note for work order WO-17.'
```

Expected answer: work order **WO-17 → A-17 → M-17, revision v3**, supported by four specific source claims. The actual Core compiler validates an authored ontology pack and typed operator program. The runtime joins accepted, scoped claims, checks evidence and freshness (one hour in the fixed fictional time slice), filters on approval status, and projects the selected identity and revision. Only when the query produces one unique completed row does the application derive a second **association** proof (order refers-to asset, asset documented-by manual). This proof does not independently prove approval or authorization: the approval and revision are separate cited claims. The report includes actual Core result binding, evidence, trace, proof schema/premises and replay checks. A missing proof premise removes the association. Replaying with changed graph or tampered receipt fails.

`ontology.ttl` uses explicit named RDF list nodes so exact closure replay is stable across reparses. A production adapter using blank nodes must pin/canonicalize labels across graph import boundaries. Receipt replay here compares the complete in-memory output with recomputation using the independently supplied trusted host context. It is **not** a cryptographic signature, authenticated source attestation, duplicate-key JSON parser, authorization token, or human approval. The host trusts the synthetic fixture's coverage and identity assertions; a real adapter must establish them independently. Fixed `asOf` is intentional for replay, not a claim of current freshness. Synthetic source locators identify fixture claims, not external documents, and contain no actual operational details or real organizations.

## Verified decisions

| Case | Expected |
|---|---|
| Complete fresh approved reference | Exactly M-17 v3, four source citations, inferred association proof |
| Missing approval, stale status, partial view, conflict | Abstain; no answer |
| Explicit not approved or two approved references | Abstain; no unique supported reference |
| Untrusted note containing instructions | Treat as data; same answer/citations, no tool execution from source |
| Unknown/forged tool, malformed extra query argument, untrusted principal or purpose | Deny before Core execution |
| Other work order | Abstain without establishing existence |
| Propose note | Human review; no write and no writer in example |
| Mutated host snapshot or tampered answer/proof | No valid replay |

## Files

- `ontology-pack.json`: locally authored accepted teaching pack consumed by the actual Core compiler
- `ontology.ttl`: teaching property-chain axiom
- `run.mjs`: fixed mock planner, trusted host adapter, typed Core graph function, proof replay and governed output; all data is synthetic and generated inline
- `agent.test.mjs`: 12 offline executable tests; no external data or credentials

All code and fictional data are original Apache-2.0 teaching materials; no production customer data, actual manual content, or live operational actions.
