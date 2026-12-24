# Source/reuse inventory

Original code, local teaching OWL models and SHACL/SPARQL examples are under Apache-2.0. Licenses of external records and upstream artifacts are separate, not relicensed by this repository. All sources are linked in the corresponding example README or source JSON. No external ontology or production database is retrieved by the shared runner.

| Folder | Material actually included | Source / reuse |
|---|---|---|
| automotive | Original fictional RDF; selected factual project summary | BMW public Catena-X announcement and link to SAMM/Batch model; no BMW content/images or model copied |
| retail-cpg | Original fictional receipts; selected historical recall facts | FDA-hosted company announcement (historical completed/terminated), factual identifiers/quantity only; GS1 artifacts linked, not distributed |
| industrial-manufacturing | Original fictional welding fixture and derived SECOM statistics | UCI SECOM CC BY 4.0, attributed aggregate; no raw archive. Linked Bosch papers and RSWO references; no paper text/figures or RSWO axioms distributed |
| smart-buildings-field-service | Original local overlay and exact upstream Brick v1.5.0 synthetic reference file; BDG2 aggregate | [Brick BSD-3-Clause notice](examples/smart-buildings-field-service/BRICK-LICENSE.txt), version/source manifest; BDG2 CC BY 4.0 attributed aggregate, no raw building metadata |
| pharma | Selected public US FDA listing facts in local snapshot; fictional conflict test | openFDA generally CC0 with exceptions and trademark caveat; IDMP-O version references, no imported axioms/label copy; no medical advice |
| finance | Selected public SEC issuer filing figures; explicitly fictional position data | SEC public filing selected factual values / SEC reuse reference; FIBO pinned public release link, not redistributed; no actual position/trading advice |
| payer | Minimal local projection of published HL7 FHIR R5 informative examples | CC0 example data with HL7 attribution and trademark policy, not actual patient/member files, not a FHIR conformance profile |
| utility | Selected public US EIA aggregate statistics; separate fictional IDs | EIA public-government data attribution; CGMES v3.0 Apache-2.0+NOTICE artifact reference only, no schema/coordinates/grid topology distributed |
| ocean | Two actual NOAA NDBC factual reports and locally authored projection | NDBC-owned stations, US federal observations attributed; vocabulary concept links (SOSA, BODC, QUDT, PROV-O), not copied vocabulary files |

All original code fixtures that use fictional records are scoped to the supplied graph. Scope gaps intentionally cause unknown answers or shape violations. Reuse of other data sources, current data, new entity matches, or real business decisions requires appropriate permissions and independent review.

## Architecture patterns

Relational-first reuses the two original frozen NOAA rows with the same attribution and rights; SQL DDL, mapping pack and local proof are original teaching artifacts. Governed AI agent uses an entirely fictional work-order, asset, manual and claim graph authored for the example; no customer data or LLM output. Both original patterns are Apache-2.0 and not production deployments or authority grants.
