# T2K industry knowledge graph examples

**Nine real-world integration patterns. One reproducible evidence workflow.**

[Industry stories](https://t2k.ai/industries/) · [Developer documentation](https://t2k.ai/developers/) · [T2K Core](https://github.com/sigaihealth/t2k-core) · [npm](https://www.npmjs.com/package/@t2kai/core)

Each example uses the published **`@t2kai/core@0.10.0`** package, not a mocked implementation or an unreleased branch. Inspect the attributed public evidence, original domain RDF projection, OWL teaching axiom, SHACL shapes, SPARQL query, expected answers, and Core's actual evidence lineage. Some source facts are observed public records or published standards examples; some operational fixtures are deliberately fictional. The distinction is part of the example, not an inferred deployment or customer claim.

## Quick start

Requires Node.js 20.10 or later (a current supported LTS is recommended) and npm. No database server, AI API key, cloud account, or production connector.

```bash
git clone https://github.com/sigaihealth/t2k-examples.git
cd t2k-examples
npm ci
npm test
npm run example -- ocean
```

The runner emits a JSON result with exact source hashes, SPARQL rows, SHACL validation findings, the inferred conclusion and its premises/schema, and what changes when one asserted statement is removed. The test command runs all nine. After dependency installation, all examples run locally without network requests. Shape nonconformance is expected in several fixtures: an intentional evidence gap is not a test failure when it matches the declared expectation.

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

Copy one example folder into a working directory of your own. Keep each source snapshot, local model, shapes, query and expected answers versioned. Define one **non-asserted** inference target and a real supporting assertion removal in `example.json`. Update the runner's explicit example list when adding a new template so all tests execute it. The existing cases provide examples of named classes, inverse properties and property chains. The full runner never fetches ontology imports or source data.

Read [DATA-SOURCES.md](DATA-SOURCES.md) before copying fixtures. See the Core [release documentation](https://github.com/sigaihealth/t2k-core/blob/core-v0.10.0/docs/releases/0.10.0.md) for the bounded profile and limitations.

## Licensing and contributions

Original code/model files are Apache-2.0; third-party source data and reference artifacts retain their own terms. See [LICENSE](LICENSE), [NOTICE](NOTICE), [DATA-SOURCES.md](DATA-SOURCES.md), and individual READMEs. Contributions should preserve source attribution and actual-vs-fictional labels with runnable tests; never submit credentials, private customer records, patient records, or operational grid/safety data.

No example is medical, financial, recall, plant release, navigation, or operational safety advice. Named sources are not represented as T2K clients.
