# T2K industry knowledge graph examples

**Nine industry examples and two architecture patterns. One reproducible evidence workflow.**

[Industry stories](https://t2k.ai/industries/) · [Developer documentation](https://t2k.ai/developers/) · [T2K Core](https://github.com/sigaihealth/t2k-core) · [npm](https://www.npmjs.com/package/@t2kai/core)

Each example uses the published **`@t2kai/core@0.11.0`** package, not a mocked implementation or an unreleased branch. Inspect the attributed public evidence, original domain RDF projection, OWL teaching axiom, SHACL shapes, SPARQL query, expected answers, and Core's actual evidence lineage. Some source facts are observed public records or published standards examples; some operational fixtures are deliberately fictional. The distinction is part of the example, not an inferred deployment or customer claim.

## Core-backed review outcomes across nine industries

Run the offline regression from a locked installation:

```sh
npm ci
npm run benchmark:industry
```

It checks **62 deliberately selected outcomes across nine examples**, including **31 explicit unknowns**, against reviewed fixture labels (baseline and evidence-removal challenge). Every example withholds at least one previously supported output after its required evidence is removed. The original narrower `npm run benchmark:evidence` remains a 14-outcome, two-domain regression for backward-compatible use. These are deterministic fixture checks, not accuracy on representative data, model benchmarks or performance claims.

| Example | Core gates the reported outcome, not just a diagnostic query |
|---|---|
| Automotive | Lot review candidate or scoped non-match; evidence loss makes one assembly unknown |
| Retail/CPG | Exact product-specific receipt and lot with retry deduplication; not inventory or recall clearance |
| Industrial manufacturing | Unique supported inspection record and machine link; duplicates or absent evidence abstain |
| Smart buildings | Exact AHU–VAV path and declared shared temperature point; no room measurement/dispatch |
| Pharma | Four source-scoped historical package/listing associations; no catalog merge or medical decision |
| Finance | Fictional USD 2m gross reconciliation with all reviewed source links, otherwise unknown |
| Payer | Historical FHIR reported 2000 SAR allowance, separately 10 USD difference; no remaining-balance/coverage claim |
| Utility | Exact published reporting quantities/provenance and arithmetic; unreported count stays unknown |
| Ocean | Frozen NOAA station/time/value and replayed unit evidence; MM/evidence removal stays unknown |

All return review-only results with `authorization: "not_authorized"`. Local RDF, deterministic Core proofs and independent direct witnesses are not external source authentication or completeness guarantees. Public source snapshots and teaching data remain independently identified.

## Start here: your first Core 0.11.0 answer

Use **Node 22 or 24 LTS** and npm. The industry and architecture examples use the published Core 0.11.0. Node 20 remains a historical compatibility test lane only; its [official support ended April 30, 2026](https://github.com/nodejs/Release/blob/main/schedule.json). No database server, AI API key, cloud account, or production connector.

```bash
git clone https://github.com/sigaihealth/t2k-examples.git
cd t2k-examples
npm ci --ignore-scripts
npm test
npm run example -- automotive --summary
```

The first run should include these lines (excerpt from the actual local output):

```text
Run status: PASSED reviewed fixture assertions, not a business decision.
Engine: @t2kai/core@0.11.0 | authorization: not_authorized
SHACL baseline: NONCONFORMANT (review gaps); 1 violation(s)
  assembly=https://t2k.ai/examples/automotive/ASSEMBLY-300 | lot=UNKNOWN (unbound)
SHACL counterexample: NONCONFORMANT (review gaps); 2 violation(s)
Replay: exact=true; altered report rejected=true; changed graph rejected=true; direct target witnessed=true
```

**This is a successful test of a missing-data case**, not a validated automotive decision. The query reports the observed LOT-A links of assemblies 100 and 200, the unresolved assembly 300 and the explicit LOT-B link of assembly 400. Removing one asserted part link makes assembly 200 unresolved and destroys the selected Core proof. Never interpret missing links as safety clearance. Run `npm run example -- automotive --json` (or omit `--summary`) for the existing full JSON contract: typed bindings, exact query/source hashes, proof details and SHACL findings. Errors still exit nonzero, with the failed artifact/expectation and review guidance.

**Next, choose your entry point:**

- Already have SQL? `npm run pattern:relational -- --summary`
- Building an agent? `npm run pattern:agent -- --summary`
- Explore other industries? Replace `automotive` with a slug in the table below.

Try a controlled missing approval without editing any files:

```bash
npm run pattern:agent -- --summary --challenge missing
```

Expected: `Status: abstain`, `Core status: needs_review`, zero writes, no answer/citation/proof disclosed, and the original receipt against the altered fixture is rejected. In an application, obtain the authorized missing approval record from its source or return the case for human review; do not guess it or weaken the policy. This is a generic public denial/abstention, not a private diagnostics endpoint.

### What the runner checks

The runner checks the installed Core package version and its executable/contract inventory against the pinned 0.11.0 release build, then compares the shipped local source, fixture, ontology, shapes, manifest and query bytes against `snapshot-lock.json`. It emits a JSON result with those local source-integrity checks, SPARQL rows, SHACL validation findings, the inferred conclusion and its premises/schema, and what changes when one asserted statement is removed. The test command runs all nine. After dependency installation, all examples run locally without network requests. Shape nonconformance is expected in several fixtures: an intentional evidence gap is not a test failure when it matches the declared expectation. Graph-local blank-node labels are normalized by occurrence for the exact artifact bytes to keep repeat runs deterministic; this is not canonicalization of arbitrary isomorphic RDF graphs. The read-only verification workflow pins action commits, disables persisted checkout credentials, uses a locked install without package scripts and records actual Node/npm versions. It runs an npm advisory audit on the supported Node 24 lane. The SELECT rows are diagnostic observations over the asserted graph, not a conformance certificate or an authorized business answer. A result can remain visible alongside a local shape failure, but do not interpret unsupported, unbound or missing paths as negative facts. The report separately identifies the actual Core-derived conclusion and its removed premise. Automotive additionally consumes the verified Core property-chain conclusions as a scoped assembly review gate: a unique proved lot and local per-assembly shape check yield a review candidate or scoped recorded nonmatch; missing/conflicting evidence yields unknown. This is not a safety clearance. A premise removal changes the gate as well as the independent diagnostic SELECT.

For the five record-derived examples (pharma, finance, payer, utility and ocean), the runner also independently compares selected local source JSON identity, values, scope and provenance fields to asserted RDF. For the four contextual/upstream examples, it verifies the released input bytes but does not pretend the external motivational data is joined to the model. These checks do not authenticate the original source, discover missing external records or guarantee completeness. The snapshot lock is a reviewable local fixture pin, not a signature or external attestation.

## Choose an example

| Example | Source context | What the scoped demo checks |
|---|---|---|
| [Automotive](examples/automotive/) | BMW / Catena-X public project; synthetic supplier graph | Two assembly review candidates; missing lineage unresolved |
| [Retail & CPG](examples/retail-cpg/) | Historical FDA notice; separate fictional receipt graph | Two product-specific accepted-receipt review candidates; retries deduplicated, missing lot unknown |
| [Industrial manufacturing](examples/industrial-manufacturing/) | Bosch research and public SECOM aggregate; synthetic weld inspection | Unique inspection evidence with duplicated/missing records withheld |
| [Smart buildings](examples/smart-buildings-field-service/) | Published Brick reference model and separate BDG2 aggregate | Four rooms, two without attributed sensor links |
| [Pharma](examples/pharma/) | Two actual openFDA product listings | Two listing identities, four package NDCs; no unsafe merge |
| [Finance](examples/finance/) | Actual SEC reported facts; separate fictional positions | USD 2m proof-gated fictional batch; removing one reviewed provenance link withholds the total; not an actual position |
| [Healthcare payer](examples/payer/) | Published HL7 FHIR illustrative records | 2,000 SAR allowance reported; remaining balance unknown |
| [Energy utilities](examples/utility/) | Actual EIA national aggregates; separate fictional asset IDs | 211,045.5 MW reported combined PV estimate; count unknown |
| [Ocean](examples/ocean/) | Two actual NOAA buoy reports | One reported temperature; one missing, not zero |

## Choose an architecture pattern

- [Relational-first](patterns/relational-first/): existing SQL stays the system of record. Run a parameterized SQLite read-only example against real public NOAA rows (optional actual PostgreSQL scratch database), compile the T2K ontology pack, map SQL rows to source-bound evidence, and verify inference with a missing-data counterexample. No graph database required.
- [Governed AI agent](patterns/governed-ai-agent/): a deterministic mock planner behind a host-enforced allowlist and evidence gate. Execute actual Core typed graph functions and OWL lineage on a synthetic work-order graph; cite the accepted records, abstain when they are incomplete, deny unauthorized tools and keep write proposals for human review. No production LLM/MCP server or writeback is enabled.

```bash
npm run pattern:relational -- --summary
npm run pattern:agent -- --summary
```

Both commands run locally with no production credentials. Omit `--summary` (or pass `--json`) for the original raw JSON outputs. The default test suite also executes both patterns. For the optional SQL PostgreSQL test, see the relational-first README's scratch-database requirement.

## Architecture

```mermaid
flowchart LR
  A["Frozen source evidence"] --> B["Local RDF facts + OWL model"]
  B --> C["SHACL validation"]
  B --> D["SPARQL over explicit facts"]
  B --> E["T2K Core: bounded OWL lineage"]
  E --> F["Exact replay + proof verification"]
  F --> G["Remove a premise; compare impact"]
  C --> H["Human-reviewable report"]
  D --> H
  G --> H
```

- **N3** parses local Turtle into RDF/JS quads. **SHACL** validators assess explicitly authored constraints, and **Oxigraph** executes the story SELECT queries over asserted data.
- **T2K Core** derives bounded OWL lineage over the asserted data plus local ontology, validates exact replay, rejects a deliberately tampered report, and computes lost/gained/changed inference support after a counterfactual edit. It also compiles a bounded direct proof query; Oxigraph executes it and Core independently verifies proof rows.
- The source graph stays unchanged. These examples are **read-only teaching workflows**, not production authorization, data equivalence certification, decisions, or complete OWL reasoning.

### Use Core directly

```js
import { Parser } from "n3";
import {
  deriveOwlLineage, verifyOwlLineage, compareOwlLineage
} from "@t2kai/core/owl-lineage";

// Parse a single asserted RDF/JS graph, including its explicitly accepted schema.
const source = new Parser({ format: "text/turtle" }).parse(`
  @prefix ex: <https://example.org/demo/> .
  @prefix owl: <http://www.w3.org/2002/07/owl#> .
  ex:containsSource owl:propertyChainAxiom (ex:containsPart ex:sourceLot) .
  ex:assembly ex:containsPart ex:part .
  ex:part ex:sourceLot ex:lot .
`);
const report = deriveOwlLineage(source);
if (!verifyOwlLineage(source, report)) throw new Error("Replay failed");
const edited = source.filter(q => q.predicate.value !== "https://example.org/demo/sourceLot");
const after = deriveOwlLineage(edited);
console.log(compareOwlLineage(report, after).lost);
```

See [scripts/run.mjs](scripts/run.mjs) for the actual implementation, output and assertions. For a new application, see [T2K Core packages and tools](https://github.com/sigaihealth/t2k-core) including `@t2kai/mcp` and `create-t2k`; the industry examples themselves do not need an MCP server or scaffold.

## Adapt a template safely (15-minute exercise)

Start on your own local branch/fork, without real records. In this exercise only
rename one **fictional** assembly that is not the inferred proof target. No value,
identity join or safety decision is guessed.

1. `git switch -c my-first-template` and copy `examples/automotive` to `examples/my-lot`. Keep its public contextual references distinct from the synthetic fixture. Add `"my-lot"` to the explicit `EXAMPLES` list in `scripts/run.mjs` so the runner/test suite recognizes it.
2. In the **copy only**, review `fixture.ttl` and change the exact fictional ID `ASSEMBLY-400` to `ASSEMBLY-401`. Change that same ID in both before/after expectations in `example.json`, and in both exact RDF term bindings in **`query-bindings.json`**. Update the copied README's label. Leave the other data, shape, query, inferred target and removed premise unchanged. LOT-B remains a known alternate within the supplied fiction; no assertion about actual safety.
3. For URI bindings the typed expected value is `{"type":"uri","value":"https://t2k.ai/examples/automotive/ASSEMBLY-401"}`; it is **not** the same as a string literal. For a numeric result include its actual RDF datatype (e.g. `{"type":"literal","value":"2","datatype":"http://www.w3.org/2001/XMLSchema#integer"}`). An unbound variable is omitted, not `""`, zero, or a null literal. Both typed and display expectations must cover baseline and counterexample.
4. Read `ontology.ttl` (local OWL model), `shapes.ttl` (local explicit-data checks) and `question.rq` (parameter/scoping logic). Compute independently what the edited fixture should return. Ensure the inference target in `example.json` is still non-asserted and its exact asserted removal genuinely loses it. Review `git diff` and source licence/actual-vs-fictional labels before accepting new fixture pins. Never generate expected rows from the same execution under test and call that evaluation.
5. Run:

```bash
npm run pin:snapshots -- --reviewed
npm run example -- my-lot --summary
npm test
```

The copied example should show 401 (not 400), the same two LOT-A review candidates, the same unknown 300 and lost conclusion after removing the selected premise. The explicit pin command only records reviewed local bytes; it is never invoked on a failed test, never establishes source authenticity and does not repair mismatched RDF or expectations. If a file changed accidentally, restore the original reviewed bytes instead.

For a genuinely new domain, replace the toy IDs/projection with authorized, versioned
sources and explicit identity/relationship mapping. Set scoped required/missing
evidence rules, properties and expected output; independently test duplicate,
ambiguous, stale, absent and wrong-scope evidence. If copying one of the five
actual-record-derived fixtures, its selected-field checks in
`scripts/source-projection.mjs` are domain-specific: add an explicit independent
source-to-RDF validation for your new slug, do not assume the original checker
automatically applies. Keep facts and interpretation separate. A local graph
could be backed by SQL or a graph store; no database/connector migration is
implied by this example.

For SQL-first adaptation, see [the relational checklist](patterns/relational-first/README.md#adapt-the-sql-first-pattern) and the separate reviewed `fixture-lock.json` procedure. For agents, start with [the finite tool contract](patterns/governed-ai-agent/) and preserve the host-owned scope/identity/policy gate. No generic automatic ontology ingestion or production authorization is promised.

## Package and tutorial versions

This checkout uses Core 0.11.0. The earlier Core 0.10.0 release and its downloadable replay bundle are preserved at the [original example commit](https://github.com/sigaihealth/t2k-examples/tree/4366448a344e5fbf9c15a4ac5f1330e0734a04c7); use that exact commit or bundle for its original replay, not a mixed-version checkout. The Core upgrade changes the engine identity and verified build inventory; both labeled benchmark reports retain every prior result, including unknowns. Existing source/fixture/ontology/query/expected-result bytes and snapshot pins are unchanged.

| Choose this | Tested release and boundary |
|---|---|
| This repository, local OWL proof and typed graph functions | Published `@t2kai/core@0.11.0`; bounded/experimental graph and inference surfaces. |
| Separate local MCP adapter | Published [`@t2kai/mcp@0.5.0`](https://www.npmjs.com/package/@t2kai/mcp/v/0.5.0), pins Core **0.8.0**. Default tools read/propose; not a transport for the 0.11.0 proof example without independently tested adaptation. |
| Separate decision lifecycle scaffold | Published [`create-t2k@0.6.0`](https://www.npmjs.com/package/create-t2k/v/0.6.0), generated project pins Core **0.8.0**. `npx create-t2k@0.6.0 my-loop`, then `cd my-loop && npm start`. Optional persisted lifecycle needs Docker/local scratch DB. |
| Historical tutorials | Crew browser demo Core 0.7.0; older decision-loop tutorial scaffold 0.5.0 and MCP 0.4.0/Core 0.5.0. Follow their tested pins, not a mixed upgrade. |

No separate MCP or scaffold package is required to run these examples. Do not
upgrade a pinned runtime without revalidating its executable inventory, proofs and
receipts. Read [DATA-SOURCES.md](DATA-SOURCES.md) before copying fixtures and the
Core [release documentation](https://github.com/sigaihealth/t2k-core/blob/core-v0.11.0/docs/releases/0.11.0.md)
for the bounded profile and limitations.

## Licensing and contributions

Original code/model files are Apache-2.0; third-party source data and reference artifacts retain their own terms. See [LICENSE](LICENSE), [NOTICE](NOTICE), [DATA-SOURCES.md](DATA-SOURCES.md), and individual READMEs. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Contributions should preserve source attribution and actual-vs-fictional labels with runnable tests; never submit credentials, private customer records, patient records, or operational grid/safety data.

No example is medical, financial, recall, plant release, navigation, or operational safety advice. Named sources are not represented as T2K clients.

### Two-domain evidence-gate regression

```sh
npm run example -- payer --summary
npm run benchmark:evidence
```

The healthcare payer example uses two **separate historic public HL7 FHIR
informative examples**, not real member data. It reports a 2,000 SAR allowance
and the separate 10 USD difference between a reported claim's payment and
benefit, only when exact local evidence, typed fields, a replayed Core inverse
provenance inference and an independent direct proof witness agree. The
remaining balance is **unknown**: usage history and a verified benefit period
are not supplied. Removing the allowance provenance edge withholds the
allowance while the separately sourced USD difference remains unchanged.
Local SHACL/conformance and provenance do not authenticate a source or determine
eligibility, clinical care, payment, or authorization.

A separate smart-building review with the pinned fictional Brick reference is available using `npm run example -- smart-buildings-field-service --summary`. It gates the declared VAV temperature-point association for four named rooms on verified two-feed lineage, reviewed exact identity and the local shape. Two rooms share one linked point; two are unknown. Remove the recorded AHU-to-VAV link and all four point outcomes are unknown, while the other VAV path remains supported. This is neither a room measurement nor authorization to dispatch or control equipment. This example is outside the two-domain regression count.

The deterministic regression checks 14 manually labeled outcomes (automotive
assembly review and payer provenance, before and after a missing-evidence
challenge), including explicit abstentions, and reruns the exact pinned
snapshots. This is not a statistical evaluation of unseen questions or a
comparison against a natural-language RAG model.


### Retail accepted-receipt review

`npm run example -- retail-cpg --summary` exposes a separate Core-backed
review gate for the fictional product P-42. The verified generic lot chain
is joined to its exact accepted receipt, product and unique event ID. Store
A's two references are one selected receipt; B's proof removal makes it
unknown, C is already unknown, and D's different recorded lot is not
store-wide clearance. No stock on hand or completeness is established.
This gate has its own adversarial tests and does not change the two-domain
14-case benchmark above.
