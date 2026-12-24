# Smart buildings and field service: service paths with evidence gaps

**Upstream fictional building reference sample, not a live BMS.** `data.ttl` is the byte-identical 60-triple `examples/rec-with-brick/building.ttl` from [Brick v1.5.0](https://github.com/BrickSchema/Brick/releases/tag/v1.5.0), pinned commit `3fdb57060a520d333910eb3902eb02ac25c5cf86`. The local `ontology.ttl` adds exactly one relation over asserted feed edges, not a new official Brick or REC axiom. It does not fetch imports or demonstrate full Brick/REC conformance. The separately sourced public BDG2 metadata summary is not joined to the fictional graph.

From the repository root, after `npm ci`:

```sh
npm run example -- smart-buildings-field-service
```

Shared runner uses the published `@t2kai/core@0.10.0` lineage API, local RDF parser, SHACL and SPARQL. It must report:

- SHACL **not conformant** because our narrow local point-evidence shape expects one explicit air-temperature sensor at each VAV, and RVAV2 has none in the reference graph. This is not full upstream validation.
- `question.rq`: four room rows. Room1/Room2 share RVAV1's linked sensor, not two independent room measurements. Room3/Room4 have an unbound temperature point, not a negative assertion.
- Inferred `MainAHU t:servesZoneViaTerminal Floor1Zone1` with actual Core `propertyChain` premises `MainAHU brick:feeds RVAV1` and `RVAV1 brick:feeds Floor1Zone1`. Replay exact graph and reject tampered proof. Remove first asserted premise in a separate graph copy: inferred zone1 fact is lost; the zone2 path remains. The old report cannot be replayed against the edited graph. Neither conclusion is a real-time airflow or operational safety determination.

## Core-backed room and point review

Run `npm run example -- smart-buildings-field-service --summary` to read a separate, scoped business review rather than treating diagnostic SELECT rows as decisions. The original pinned data, local ontology and shape files remain unchanged.

| Scoped room | Baseline review | Remove MainAHU → RVAV1 feed edge |
| --- | --- | --- |
| Room1 | Linked declared temperature point at RVAV1 | Unknown: recorded service path lost |
| Room2 | Linked **same** declared temperature point at RVAV1 | Unknown: recorded service path lost |
| Room3 | Unknown: RVAV2 temperature point not supplied; recorded path supported | Unknown point; recorded RVAV2 path still supported |
| Room4 | Unknown: RVAV2 temperature point not supplied; recorded path supported | Unknown point; recorded RVAV2 path still supported |

The review requires fixed exact room/zone/terminal identity, unique asserted containment and feed links, a Core property-chain conclusion with the exact two feed premises, successful whole-graph replay, and an independently verified direct proof witness. It then checks a unique typed, reviewed VAV temperature-point identity and explicit point-to-device link plus the narrow local SHACL shape. The two room results share **one** VAV sensor link; neither is an independent room temperature measurement. The gate reports all four named rooms even when a diagnostic SPARQL path disappears. Conflicting paths/points, missing identifiers or links, unreviewed replacements, locally asserted conclusions and alias substitutions are withheld, not treated as unaffected rooms. A new, locally asserted sensor at RVAV2 is not independently reviewed source evidence.

The bounded lineage applies to an upstream fictional reference file, not live equipment. No telemetry, verified physical airflow, temperature reading, maintenance action, work assignment, safety decision, dispatch, control or authorization follows from these results.

Additional independent point-coverage check (not a Core proof): optional `python3 -m venv .venv`, `.venv/bin/pip install -r requirements.txt`, `.venv/bin/python verify.py`. Expect `verified-result.json`, with two linked and two unknown point statuses. Adding a second competing sensor or removing the only explicit link results in unknown. Removing the feed path cannot declare its downstream rooms unaffected. The original upstream file is not mutated.

## Data and rights

- Original Brick reference graph: Copyright (c) 2016–2026 Brick Consortium, Inc. BSD 3-Clause; full copyright, terms, disclaimer in `BRICK-LICENSE.txt`. Retain these when sharing `data.ttl`. Exact bytes SHA-256 `5cb46ad196a2d6736ac6575f9be8216056bb19d561d7dc743b862b5df2fbc2dc`. No endorsement by Brick contributors. `ontology.ttl`, `shapes.ttl`, `question.rq` are independent local additions, not upstream files.
- Real public metadata summary: Miller et al. (2020). Building Data Genome Project 2 v1.0. Zenodo. [DOI 10.5281/zenodo.3887306](https://doi.org/10.5281/zenodo.3887306), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). `bdg2-summary.json` is derived aggregate/selected pseudonymous non-coordinate fields only. Source raw metadata/meter files not bundled. To independently verify, retrieve pinned metadata CSV via the LFS media URL in `sources.json`, then `python3 verify-bdg2.py /path/to/metadata.csv`; the expected file hash is enforced. No private BMS data or building/site identification is inferred.
- `story.md` and `sources.json` contain factual links to external studies, not T2K customer case claims.

No sensor telemetry collection, credentials, control, dispatch, staffing decision, certification, energy savings claim, inference of actual airflow or safety. A real facilities supervisor must verify topology, data completeness, qualifications and access before assigning work.
