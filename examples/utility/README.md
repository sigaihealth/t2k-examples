# Energy utilities: reconcile reporting quantities and evidence

This read-only example uses the **published `@t2kai/core@0.11.0` package**
for semantic lineage and impact; N3 parses original local Turtle,
rdf-validate-shacl validates original teaching shapes, and Oxigraph executes
fixed SPARQL. The factual input is a public national EIA statistic table,
not a live grid, plant topology, asset registry or operating condition.
Two entirely fictional metadata records demonstrate ambiguous display names,
separately from the EIA data.

## Run from the repository root

```sh
npm ci
npm run example -- utility
npm test
```

The example itself uses checked-in local artifacts. No live grid access, API
key, network fetch, model, inference endpoint, external graph write, control
or dispatch action. `example.json` asserts exact query bindings, SHACL gates,
and a proof/impact challenge. Empty result rows for missing fields are
unknown, not zero or clearance.

| Question | Expected on supplied graph |
| --- | --- |
| 2025 estimated combined PV net summer capacity? | 211,045.5 MW, published estimate |
| Combined PV generator count? | Unknown, not reported; 7,999 is utility-scale only |
| Utility-scale PV nameplate minus net summer capacity? | 937.8 MW; distinct quantity definitions, not a data conflict |
| Published combined PV estimate minus sum of displayed utility- and small-scale summer rows? | 0.1 MW, compatible with rounding separately displayed figures. Preserve EIA's reported total. |
| Two fictional records named Solar North? | Two distinct source IDs; name match does not establish identity. |

The source-selected data is in `source-facts.json`; `data.ttl` maps public
aggregate rows with exact source URL, date, year, facility scope, capacity
unit and estimate status. `ontology.ttl` is an original local ontology:
published capacity observations are reporting evidence, fictional asset
metadata records are a separate class, and
`story:isSourceOfMappedObservation owl:inverseOf prov:wasDerivedFrom`
makes the asserted source link traversable in reverse. No external CIM
axioms or inferred actual asset identity are imported.

The actual Core proof target is the EIA Table 4.3 source →
`story:pv-all` public aggregate observation inverse link, derived from its
asserted provenance. Removing that single exact premise in an in-memory
copy must lose the target, fail original-proof replay on altered graph, fail
the required-source SHACL shape, and remove the scoped combined capacity and
arithmetic residual query rows. The missing combined generator count stays
unknown, unrelated utility metric comparison still has its source, and
fictional same-name ambiguity remains visible. An altered proof must fail
verification; no original facts or sources are modified.

## Source and reuse

- Source: U.S. Energy Information Administration, *Electric Power Annual*,
  [Table 4.3 Existing Capacity by Energy Source, 2025](https://www.eia.gov/electricity/Annual/table.php?t=epa_04_03.html),
  published October 21, 2026. Source-selected factual figures from the 2025
  table, utility-scale and small-scale distinctions retained. Raw source
  table fetched and values verified 2026-12-24 UTC; raw HTML SHA-256 at that
  retrieval `4e08148b915421e1f273f48d45bf4464ace63b8ac53e08a9b2ea44a4e91326a0`.
  Published data are U.S. national aggregates and not current operational
  measurements. [EIA copyright and reuse](https://www.eia.gov/about/copyrights_reuse.php)
  permits public-domain EIA data reuse with source and date acknowledgement;
  no third-party media copied.
- [ENTSO-E official CGMES Application Profiles Library](https://www.entsoe.eu/data/cim/cim-for-grid-models-exchange/)
  and [CGMES v3.0 archive](https://github.com/entsoe/application-profiles-library/releases/tag/cgmes3.0):
  exact reviewed commit `8eff738bda72dc3a97fc24bf021dc78773814111`,
  [Equipment RDFS vocabulary](https://github.com/entsoe/application-profiles-library/blob/8eff738bda72dc3a97fc24bf021dc78773814111/CGMES/RDFS/61970-600-2_Equipment-AP-Voc-RDFS2020.rdf)
  SHA-256 `e95c02b1eca667dabf7c8bf0e0a0e47f0b4813c8a3899eb55e50608fdb4ba27d`
  and [Equipment Simple SHACL constraints](https://github.com/entsoe/application-profiles-library/blob/8eff738bda72dc3a97fc24bf021dc78773814111/CGMES/SHACL/TTL/61970-600-2_Equipment-AP-Con-Simple-SHACL.ttl)
  SHA-256 `f80369ece84b8e28cbbdbd32310b65e77ab614551a4b4c472cb95ceff42fd56c`.
  Retrieved 2026-12-24 UTC; SHACL ontology versionIRI
  `http://iec.ch/TC57/ns/CIM/CoreEquipment-EU/Constraints/3.0`, versionInfo
  `3.0.0`. The namespace `http://iec.ch/TC57/CIM100#` contains
  `IdentifiedObject.mRID` and `IdentifiedObject.name`; linked named-property
  cardinality shapes each require 1..1. A name may be nonunique; mRID is
  scoped to a model exchange authority. Only exact reference links and terms
  are used; no external vocabulary, constraints, operational grid data or
  sensitive asset model contents redistributed. APL
  [Apache-2.0 license](https://github.com/entsoe/application-profiles-library/blob/8eff738bda72dc3a97fc24bf021dc78773814111/LICENSE.txt)
  and [NOTICE](https://github.com/entsoe/application-profiles-library/blob/8eff738bda72dc3a97fc24bf021dc78773814111/NOTICE.txt);
  attribution to ENTSO-E; no certification, endorsement or compatibility
  claim. EIA aggregate observations are not CIM instances. The local
  metadata shape is not a complete CGMES validator.

For a real utility pilot, use independently authorized non-operational source
exports, verify quantity semantics, source authority, identifiers, time
windows, coverage and steward approval. Keep grid operations, switching,
dispatch, control systems, equipment topology and safety decisions outside
this reporting example.

The original standalone story queries are preserved in
`original-story-queries.json`. The executable `.rq` queries additionally pin
assumed source provenance where they make a supported result; this ensures
missing required provenance cannot produce a stale numerical answer.

## Core-backed reporting review gate

The JSON runner includes `domainProofGate.baseline` and
`afterRemovingEvidence`: a separate bounded decision over the reviewed
local reporting rows, not just diagnostic SELECT output. Each positive
local value requires exactly one non-asserted Core inverse provenance
conclusion, replayed on the exact graph and independently witnessed by the
bounded Core direct proof query; scoped SHACL and exact typed row, year,
source release, estimate flag and MW quantity checks are separate. The
rounding residual additionally requires utility-scale and small-scale
source proofs, then exact decimal subtraction, not floating-point
arithmetic. The proof establishes a local source relationship, not EIA's
external truth or completeness.

| Reviewed question | Baseline | After removing the combined PV source link |
| --- | --- | --- |
| Published combined PV net summer estimate | 211045.5 MW with source proof | Unknown |
| Combined generator count | Unknown (not reported) | Unknown |
| Utility PV nameplate minus net summer | 937.8 MW, distinct quantity definitions | 937.8 MW, unrelated proof retained |
| Combined estimate minus displayed component rows | 0.1 MW, three source proofs, compatible with rounding | Unknown |
| Fictional same-name identity | Unknown; display name is not identity evidence | Unknown |

The gate abstains for conflicting or changed scoped fields, incorrect RDF
datatype, unit, year, source date, missing required proof, or fabricated
asserted inverse edge; replay against an altered report is rejected. The
unreported combined generator count remains unknown even when an extra
count is supplied; utility-scale count is not substituted. No inference
of actual asset identity, grid conditions, equipment, reliability, safety,
control, dispatch, or operating authorization is made.
