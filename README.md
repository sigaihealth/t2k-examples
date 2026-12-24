# T2K industry knowledge graph examples

**Nine industry examples and two architecture patterns. One reproducible evidence workflow.**

[Industry stories](https://t2k.ai/industries/) · [Developer documentation](https://t2k.ai/developers/) · [T2K Core](https://github.com/sigaihealth/t2k-core) · [npm](https://www.npmjs.com/package/@t2kai/core)

Each example uses the published **`@t2kai/core@0.10.0`** package, not a mocked implementation or an unreleased branch. Inspect the attributed public evidence, original domain RDF projection, OWL teaching axiom, SHACL shapes, SPARQL query, expected answers, and Core's actual evidence lineage. Some source facts are observed public records or published standards examples; some operational fixtures are deliberately fictional. The distinction is part of the example, not an inferred deployment or customer claim.

## Quick start

Requires Node.js 20.10 or later and npm. Use a supported Node 22 or 24 LTS release. Node 20 remains a historical compatibility test lane only; its [official support ended April 30, 2026](https://github.com/nodejs/Release/blob/main/schedule.json). No database server, AI API key, cloud account, or production connector.

```bash
git clone https://github.com/sigaihealth/t2k-examples.git
cd t2k-examples
npm ci --ignore-scripts
npm test
npm run example -- ocean
```

The runner checks the installed Core package version and its executable/contract inventory against the pinned 0.10.0 release build, then compares the shipped local source, fixture, ontology, shapes, manifest and query bytes against `snapshot-lock.json`. It emits a JSON result with those local source-integrity checks, SPARQL rows, SHACL validation findings, the inferred conclusion and its premises/schema, and what changes when one asserted statement is removed. The test command runs all nine. After dependency installation, all examples run locally without network requests. Shape nonconformance is expected in several fixtures: an intentional evidence gap is not a test failure when it matches the declared expectation. Graph-local blank-node labels are normalized by occurrence for the exact artifact bytes to keep repeat runs deterministic; this is not canonicalization of arbitrary isomorphic RDF graphs. The read-only verification workflow pins action commits, disables persisted checkout credentials, uses a locked install without package scripts and records actual Node/npm versions. It runs an npm advisory audit on the supported Node 24 lane. The SELECT rows are diagnostic observations over the asserted graph, not a conformance certificate or an authorized business answer. A result can remain visible alongside a local shape failure, but do not interpret unsupported, unbound or missing paths as negative facts. The report separately identifies the actual Core-derived conclusion and its removed premise.

For the five record-derived examples (pharma, finance, payer, utility and ocean), the runner also independently compares selected local source JSON identity, values, scope and provenance fields to asserted RDF. For the four contextual/upstream examples, it verifies the released input bytes but does not pretend the external motivational data is joined to the model. These checks do not authenticate the original source, discover missing external records or guarantee completeness. The snapshot lock is a reviewable local fixture pin, not a signature or external attestation.

## Choose an example

| Example | Source context | What the scoped demo checks |
|---|---|---|
| [Automotive](examples/automotive/) | BMW / Catena-X public project; synthetic supplier graph | Two assembly review candidates; missing lineage unresolved |
| [Retail & CPG](examples/retail-cpg/) | Historical FDA notice; separate fictional receipt graph | Two locations match a fictional lot; unknown lot remains unknown |
| [Industrial manufacturing](examples/industrial-manufacturing/) | Bosch research and public SECOM aggregate; synthetic weld inspection | Unique inspection evidence with duplicated/missing records withheld |
| [Smart buildings](examples/smart-buildings-field-service/) | Published Brick reference model and separate BDG2 aggregate | Four rooms, two without attributed sensor links |
| [Pharma](examples/pharma/) | Two actual openFDA product listings | Two listing identities, four package NDCs; no unsafe merge |
| [Finance](examples/finance/) | Actual SEC reported facts; separate fictional positions | USD 2m deduplicated example exposure; not an actual position |
| [Healthcare payer](examples/payer/) | Published HL7 FHIR illustrative records | 2,000 SAR allowance reported; remaining balance unknown |
| [Energy utilities](examples/utility/) | Actual EIA national aggregates; separate fictional asset IDs | 211,045.5 MW reported combined PV estimate; count unknown |
| [Ocean](examples/ocean/) | Two actual NOAA buoy reports | One reported temperature; one missing, not zero |

## Choose an architecture pattern

- [Relational-first](patterns/relational-first/): existing SQL stays the system of record. Run a parameterized SQLite read-only example against real public NOAA rows (optional actual PostgreSQL scratch database), compile the T2K ontology pack, map SQL rows to source-bound evidence, and verify inference with a missing-data counterexample. No graph database required.
- [Governed AI agent](patterns/governed-ai-agent/): a deterministic mock planner behind a host-enforced allowlist and evidence gate. Execute actual Core typed graph functions and OWL lineage on a synthetic work-order graph; cite the accepted records, abstain when they are incomplete, deny unauthorized tools and keep write proposals for human review. No production LLM/MCP server or writeback is enabled.

```bash
npm run pattern:relational
npm run pattern:agent
```

Both commands run locally with no production credentials. The default test suite also executes both patterns. For the optional SQL PostgreSQL test, see the relational-first README's scratch-database requirement.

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

## Create your own template

Copy one example folder into a working directory of your own. Keep each source snapshot, local model, shapes, query and expected answers versioned. Define one **non-asserted** inference target and a real supporting assertion removal in `example.json`. Update the runner's explicit example list when adding a new template so all tests execute it. Intentionally edit your own local source snapshot, RDF mapping, shapes, queries, expected rows, and exact proof/removed premise together. Review differences and keep actual-versus-fictional labels; then explicitly regenerate the local fixture pins with `npm run pin:snapshots -- --reviewed` and rerun `npm test`. This deliberately re-pins your reviewed inputs; it is never run automatically and does not authenticate the edits. The five selected field-projection checks remain separately enforced, so changing only the JSON or only its mapped RDF still fails. The existing cases provide examples of named classes, inverse properties and property chains. The full runner never fetches ontology imports or source data.

Read [DATA-SOURCES.md](DATA-SOURCES.md) before copying fixtures. See the Core [release documentation](https://github.com/sigaihealth/t2k-core/blob/core-v0.10.0/docs/releases/0.10.0.md) for the bounded profile and limitations.

## Licensing and contributions

Original code/model files are Apache-2.0; third-party source data and reference artifacts retain their own terms. See [LICENSE](LICENSE), [NOTICE](NOTICE), [DATA-SOURCES.md](DATA-SOURCES.md), and individual READMEs. Contributions should preserve source attribution and actual-vs-fictional labels with runnable tests; never submit credentials, private customer records, patient records, or operational grid/safety data.

No example is medical, financial, recall, plant release, navigation, or operational safety advice. Named sources are not represented as T2K clients.
