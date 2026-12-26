# Relational-first semantic architecture

**Keep your existing SQL database as the system of record. Add a semantic evidence layer without migrating to a graph database.** This is an original, local reference pattern using real frozen NOAA NDBC observations, not a deployed NOAA integration. It demonstrates the same code against embedded SQLite and an optional actual PostgreSQL scratch database.

## Architecture

```mermaid
flowchart LR
  A["SQL/ERP/warehouse<br>system of record"] --> B["Read-only transaction<br>parameterized query / view"]
  B --> C["T2K Core ontology pack<br>reviewed source mapping"]
  C --> D["Canonical evidence +<br>mapping receipts"]
  D --> E["Local RDF projection<br>SHACL / SPARQL"]
  E --> F["T2K Core OWL lineage<br>verify / compare"]
  F --> G["Evidence / unknown<br>human review"]
  G -. proposed, not executable .-> A
```

SQL remains authoritative. Stable PK/FK IDs preserve identity; mapping produces a *candidate* graph with source identity, event/observed times, raw row hashes, mapping version and receipt hash. One can materialize a graph in a graph database if workloads justify it, but neither this example nor the Core reasoner requires one. In enterprise implementation, use an independently authorized read-only service account/row policy, repeatable-read snapshot or CDC watermark, preserve source revision and idempotency, then gate any writeback through controlled SQL transactions and human authorization. No live CDC or writeback implemented here.

## Run

From the repository root:

```sh
npm ci --ignore-scripts
npm run pattern:relational -- --summary
node --test patterns/relational-first/relational.test.mjs
```

Omit `--summary` or use `--json` for the unchanged machine-readable report. Default is an in-memory SQLite engine (via `sql.js`), no services or credentials. It initializes temporary fixture data, uses parameterized SQL and an actual query-only read transaction. Optional **local PostgreSQL**: create a new empty throwaway database named `t2k_relational_demo` on loopback, authenticate by your own local credentials, and set the environment variable:

```sh
# An example URI, not a real credential.
T2K_DEMO_PG_URL='postgresql://demo:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/t2k_relational_demo' \
  npm run pattern:relational -- --summary
```

The driver accepts only numeric loopback (127.0.0.1 or ::1), explicit port and demo credentials, and database name `t2k_relational_demo`; query/fragment overrides and differently named databases are rejected before connection. Credentials are not printed. It creates **session-scoped TEMP tables** with the same schema, inserts only public teaching fixtures, then queries in a PostgreSQL `REPEATABLE READ READ ONLY` transaction; it neither creates nor updates persistent tables. Do not point to your production database. Local PostgreSQL 17 rehearsal and default SQLite were both tested; no persistent tables remained after the PostgreSQL run.

## Verified results

- Public reports at 2026-12-24 04:30 UTC: NDBC 46027 has `MM` → SQL NULL, NDBC 46041 has 11.8 °C. Parameterized LEFT JOIN returns both. No `COALESCE(...,0)`.
- Published Core 0.12.1 really compiles `ontology-pack.json` in deployment mode, resolves its reviewed local mapping, and maps the two SQL result rows with field-level provenance. An exact repeat using a bound prior receipt is marked duplicate; changing the payload under the accepted idempotency key is rejected by Core, and an unreviewed source schema is quarantined. This does not promote mapped values to accepted truth.
- Local SHACL reports one missing-result gap; SPARQL returns two station rows, only one temperature bound.
- Published Core bounded lineage derives the selected report's `reportedTemperatureUnit` from actual result and unit evidence, verifies original report, and rejects modified derivation. Restricting SQL scope to 46027 only removes the supported conclusion and rejects replay of old graph. This is a hypothetical scope change, not a claim that a sensor failed. All persisted source rows remain unchanged.
- `fixture-lock.json` pins the reviewed local fixture, model, SQL, shape and query hashes and selected mapping revision. These hashes are a change-detection control, not a signature. Independent checks tie station IDs to the canonical station URLs, verify unique header columns, equal row/units widths, WTMP token, units, date and snapshot scope, reject inconsistent/missing provenance, and require complete SQL and mapped receipt/field projections to match the frozen inputs. The same exact frozen input bytes are used throughout execution; candidate re-pinning does not resolve contradictory source fields. These checks still do not authenticate the remote source or certify scientific quality. To adapt the template, author/review new source mapping, select expected answers and failure cases, then deliberately update the lock and tests. Do not blindly repin ambiguous/unreviewed data.

## Adapt the SQL-first pattern

Work in a local copy first; this example has a separate reviewed lock for its
fixed public NOAA scope. New records require an explicit source identity and
mapping, not arbitrary SQL pointed at existing production data.

1. Review source rights, `case-data.json` raw header/units/rows, stable PK/FK IDs,
   station/source URL alignment, observation timestamps and scope. Preserve
   null/missing readings. `scripts/ndbc-source.mjs` has intentionally narrow
   NOAA fixture checks; a new source needs its own reviewed adapter, not a bypass.
2. Review `schema.sql` constraints and `question.sql` parameterized SELECT,
   date, scope and snapshot. Keep read-only/query-only behavior and independent
   SQL projection checks in `evidence-checks.mjs` and `run.mjs`; a production SQL
   adapter needs its own least-privilege transaction, source authority and read scope.
3. Review `ontology-pack.json` mapping ID, version, source schema/field
   authority/provenance, and `ontology.ttl`/SHACL/`presence.rq`.
   Review the independently expected SQL and RDF rows, source locators, derived
   target and missing-data counterexample in `run.mjs` and tests. The existing
   fixed date/two-station checks are scoped teaching contracts, not configurable
   ETL; adapt them independently for new evidence.
4. After reviewing source rights, changes and expected failure cases:

```sh
npm run pattern:relational:pin -- --reviewed
git diff -- patterns/relational-first/fixture-lock.json
npm run pattern:relational -- --summary
npm test
```

The explicit pin command compiles the reviewed local ontology mapping and
checks the source fixture, then writes file hashes and canonical mapping hash.
It does not validate the SQL answer, execute database writes, or repair invalid
source evidence; the separate runner/tests remain required. Restore a file
instead of re-pinning if the change was unintended.

## Files and sources

`schema.sql` — ordinary SQL PK/FK/null constraints; `question.sql` — explicit query; `ontology-pack.json` — original T2K mapping; `ontology.ttl` — bounded local OWL schema; `shapes.ttl` & `presence.rq` — local validation and SELECT; `case-data.json` — frozen factual public NOAA rows; `run.mjs` — complete implementation; `relational.test.mjs` — baseline and fail-closed tests.

Source: [NOAA NDBC 46041](https://www.ndbc.noaa.gov/station_page.php?station=46041), [46027](https://www.ndbc.noaa.gov/station_page.php?station=46027), [measurement dictionary](https://www.ndbc.noaa.gov/faq/measdes.shtml). NOAA-owned federal factual observations with attribution, no endorsement. [Public domain guidance](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright). Original local code/models Apache-2.0; SOSA, QUDT, BODC and PROV-O identifiers are references, not licensed ontology imports. The presence check is not full scientific QC, forecast, navigation advice or safety guidance.
