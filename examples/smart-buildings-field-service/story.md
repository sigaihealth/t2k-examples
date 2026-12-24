# Smart buildings & field service | Know what an asset serves before assigning work

**Market card** · Facilities operations · Building automation · Field-service planning · Reference architecture + independently runnable public ontology fixture

**A facilities manager asks, “Which rooms does this air handler serve, and do we have the right sensor evidence before an inspection?”** BMS point names, BIM room identifiers and maintenance work orders often describe different pieces of the same system. Connecting them as an evidence graph can show affected zones, the exact linked sensor, known gaps and what a human planner still needs to verify. It must not invent a sensor or assume the absence of a point means no risk.

### Public evidence (not T2K customer results)

- **90 buildings / more than 9.1 billion data points.** The Mortar research testbed, described in a 2020 publication, used Brick for building metadata. This is historical reported research scope, not a currently connected T2K dataset. [LBL publication record](https://eta.lbl.gov/publications/mortar-open-testbed-portable-building).
- **1,636 buildings / 3,053 meters.** The Building Data Genome 2 v1.0 open release includes two years (2016–17) of hourly energy meter data, approximately 53.6 million potential measurements. We independently checked the public metadata file, verified its published LFS hash and counted 1,636 building IDs, 19 sites, **1,195 blank floor-count** fields, **819 blank year-built** fields and **21 blank use-type** fields. Missing values are missing, not zero. [Miller et al., 2020 data release, CC BY 4.0](https://doi.org/10.5281/zenodo.3887306), [data descriptor](https://doi.org/10.1038/s41597-020-00712-x). Our package contains derived aggregate and select pseudonymous non-coordinate rows only, not the original full meter series.
- **5.9 million US commercial buildings (2018 estimate)**; estimated $141 billion in energy spend that year. This is a dated national survey context, not a claim of achievable savings. [US EIA 2018 CBECS](https://www.eia.gov/consumption/commercial/).

### Proposed architecture — six stages
1. **Sources:** approved BMS point/equipment exports, BIM or room list, asset register and maintenance/qualification exports; keep source owner, version, observation time and time-series key. No live BMS access; no resident identifiers or private telemetry.
2. **Map:** map location IDs and point IDs to explicit URIs. Equipment relation and point ownership require reviewed identity; do not infer from a label alone. Check duplicates, missing units/timezones and stale evidence.
3. **Ontology:** adopt appropriate pinned Brick/RealEstateCore terms. In exact upstream Brick 1.5.0 reference example, `brick:Air_Handler_Unit`, `brick:Variable_Air_Volume_Box_With_Reheat`, `brick:feeds`, `brick:Air_Temperature_Sensor`, `brick:isPointOf` link equipment and sensors; `rec:Building`, `rec:Level`, `rec:Zone`, `rec:Room`, `rec:isPartOf`, `rec:includes` link spaces/collections. Separately model work order and qualification evidence with customer-approved concepts; do not claim standard conformance or full BIM-to-BMS mappings.
4. **SHACL + SPARQL:** local contract checks one linked air-temperature sensor per VAV for this particular question; explicit path query returns AHU→VAV→zone←room and optionally linked temperature point. Missing, duplicate or unknown point association stays unknown. No equipment commands.
5. **Proof:** show the original licensed fixture and precise edges; provide evidence/source hashes; keep room topology distinct from meter observations and team qualifications. A GraphRAG assistant can propose query wording, but the fixed SPARQL path is reproducible without AI. No GraphRAG benchmark is claimed.
6. **Human planning:** facilities supervisor reviews impact scope and missing links; confirms field-service qualifications, safety and availability in approved systems before assignment. No automatic dispatch or actuation.

### Demonstrated upstream example, no live measurements

Brick release **v1.5.0**, published 2026-10-29, reference file `examples/rec-with-brick/building.ttl`; exact commit `3fdb57060a520d333910eb3902eb02ac25c5cf86`; **BSD 3-Clause** license and attribution bundled. This is the project's fictional reference building, not the BDG2 dataset or a deployed building. The unmodified file is bundled as `data.ttl` and contains 60 explicit triples. Exact local SPARQL question: “Which rooms are connected downstream of MainAHU through VAVs, and which VAVs have a declared air-temperature sensor link?”

| Supplied room | Topology | Evidence |
|---|---|---|
| Room1, Room2 | MainAHU → RVAV1 → Floor1Zone1 | Both rooms share linked sensor AirTempSensor_RVAV1, not independent room readings |
| Room3, Room4 | MainAHU → RVAV2 → Floor1Zone2 | Unknown temperature point; no explicit link in file |

Local SHACL coverage contract detects one gap (RVAV2). `verify.py` uses actual RDFLib SPARQL and pySHACL, verifies exact output, then adds a second competing point (unknown), removes the link (unknown) or removes a path (unresolved rather than unaffected). It does not import the remote Brick ontology or assert full conformance. BSD attribution retained with unmodified original TTL. `bdg2-summary.json` independently verifies real public building metadata missingness, not topology; never joins those pseudonymous buildings to Brick's fictional reference building.

**CTA:** “See the equipment, evidence and gaps in one review.” Link to Studio Workbench `https://studio.t2k.ai/workbench` to import RDF/SHACL. A separate synthetic industrial-starter candidate demonstrates a related qualification review (132 triples, Cedar supported, Alder expired, Willow unknown, fixed time). The standalone example in this repository is runnable offline; no live deployment is claimed. **No live building, customer deployment, cost savings, safety certification, dispatch or endorsement claim.**
