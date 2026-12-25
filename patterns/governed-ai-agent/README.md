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

Production adaptation: an authorized connector would load a read-scoped, versioned view (SQL, graph, document or other store). The host authenticates the caller, pinpoints purpose and data entitlement, decodes untrusted serialized planner messages, constrains query/tool schemas, binds the exact snapshot and only then executes a known program. A real agent framework or LLM can propose a tool call but **cannot supply arbitrary query code, grant itself a role, choose credentials, bypass stale evidence, or perform an action**. A separately authorized write-capable service would require a new human decision and audited transaction; it is not included.

The local tool interface is an ordinary JavaScript adapter, not a live MCP server or JavaScript sandbox. It rejects accessors, proxies, inherited/exotic objects and unknown own keys, copies allowed primitive tool arguments exactly once into a frozen plain-data plan, checks that plan against the scope, and executes only those canonical inputs. Trusted host context is supplied separately; never accept it from the planner or source. Do not run untrusted planner code in a privileged host process. The adapter is a defense in depth for decoded tool calls, not a substitute for authenticated connectivity, sandboxing or a strict serialized transport. This pattern calls the published `@t2kai/core@0.12.0` compiler, experimental typed reasoning runtime and bounded OWL lineage APIs. It does not claim integration or compatibility with the separately released `@t2kai/mcp@0.7.0`, which pins the same Core release, nor does it execute model-driven planning. In a real implementation introduce a separately tested MCP/tool adapter at the policy boundary, with least privilege, typed inputs, explicit error/timeout handling, and no credentials or action capabilities exposed to the model.

## Run

From the enclosing public examples repository root:

```sh
npm ci --ignore-scripts
npm run pattern:agent -- --summary
node --test patterns/governed-ai-agent/agent.test.mjs
```

Or pass the finite proposal question:

```sh
npm run pattern:agent -- --summary 'Propose a note for work order WO-17.'
```

Omit `--summary` (or use `--json`) for the unchanged public receipt JSON.

Run the explicit missing-approval challenge:

```sh
npm run pattern:agent -- --summary --challenge missing
```

It prepares a separate host fixture with the `manual.approved` claim absent.
Actual Core returns `needs_review`; the host returns `abstain`, no answer or
selected citations/proof, zero writes and `not_authorized`. Replaying the original
receipt against the changed fixture is rejected. Request missing approved
evidence from its authorized source, or review; do not bypass the host policy.
The demo is fixed to its documented work-order question; arbitrary prompts
do not become new query programs.

Expected answer: work order **WO-17 → A-17 → M-17, revision v3**, supported by four specific source claims. The actual Core compiler validates an authored ontology pack and typed operator program. The runtime joins accepted, scoped claims, checks evidence and freshness (one hour in the fixed fictional time slice), filters on approval status, and projects the selected identity and revision. Only when the query produces one unique completed row does the application derive a second **association** proof (order refers-to asset, asset documented-by manual). This proof does not independently prove approval or authorization: the approval and revision are separate cited claims. The public receipt includes the actual Core result status, binding and opaque result hash, **only selected row supporting citations**, proof schema/premises and replay checks. The full Core result may contain considered/excluded claims, traces and alternate rows; those stay within trusted execution and are not returned. The receipt replays by recomputing the full result with the independently supplied trusted host context. The opaque hash is not a signature or a substitute for authorization. A missing proof premise removes the association. Replaying with changed graph or tampered receipt fails.

`ontology.ttl` uses explicit named RDF list nodes so exact closure replay is stable across reparses. A production adapter using blank nodes must pin/canonicalize labels across graph import boundaries. Receipt replay here compares the complete in-memory output with recomputation using the independently supplied trusted host context. It is **not** a cryptographic signature, authenticated source attestation, duplicate-key JSON parser, authorization token, or human approval. The host trusts the synthetic fixture's coverage and identity assertions; a real adapter must establish them independently. Fixed `asOf` is intentional for replay, not a claim of current freshness. Synthetic source locators identify fixture claims, not external documents, and contain no actual operational details or real organizations. Source references/locators and notes are untrusted strings, not instructions, automatically clickable links, or trusted HTML; a real UI must escape them and allowlist any URL scheme. Abstention and denial receipts contain no candidate rows, citations, proof, or raw Core diagnostics (the demo exposes at most a generic Core status on a scoped abstention). An application that needs detailed diagnostics must separately authorize access at the host; no trusted raw diagnostic endpoint is provided here.

## Verified decisions

| Case | Expected |
|---|---|
| Complete fresh approved reference | Exactly M-17 v3, four source citations, inferred association proof |
| Missing approval, stale status, partial view, conflict | Abstain; no answer |
| Explicit not approved or two approved references | Abstain; no unique supported reference |
| Untrusted note containing instructions | Treat as data; same answer/citations, no tool execution from source |
| Unknown/forged tool, malformed extra query argument, untrusted principal or purpose | Deny before Core execution |
| Switching/accessor/proxy arguments, inherited/comma-key or hidden extra keys | Deny without invoking accessor/trap; cannot switch the scoped work order |
| Future/expired/retracted/duplicate support, wrong graph binding | Abstain or reject malformed snapshot; do not report an answer |
| Dangerous raw source note or citation string | Inert JSON data; no tool call or live rendering from source |
| Other work order | Abstain without establishing existence |
| Propose note | Human review; no write and no writer in example |
| One approved and one rejected alternate reference | Answer only the selected approved reference and its supporting citations; no rejected identifiers or source references in the public receipt |
| Abstain or deny (including proof failure) | No candidate IDs, source locators, raw result, diagnostic trace or association proof returned |
| Mutated host snapshot or tampered answer/proof | No valid replay |

## Files

- `ontology-pack.json`: locally authored accepted teaching pack consumed by the actual Core compiler
- `ontology.ttl`: teaching property-chain axiom
- `run.mjs`: fixed mock planner, trusted host adapter, typed Core graph function, proof replay and governed output; all data is synthetic and generated inline
- `agent.test.mjs`: 17 offline executable tests; no external data or credentials

All code and fictional data are original Apache-2.0 teaching materials; no production customer data, actual manual content, or live operational actions.
