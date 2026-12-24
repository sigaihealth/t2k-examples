# Ocean & environment | Don't turn missing sensor data into zero

**Buyer:** Marine observatory data manager, environmental monitoring analyst, port sustainability lead.  
**Problem:** Two buoy feeds arrive in the same hourly report. A spreadsheet or AI might silently treat a blank temperature as zero, or average readings that do not exist. The analyst wants to know exactly which station reported a water-temperature value, with the time, unit and original source, before deciding whether to include it in a scientific comparison.

## Two real public source rows
Frozen excerpts fetched 24 Dec 2026 UTC from NOAA National Data Buoy Center (NDBC), both 04:30 UTC:
| Station | WTMP | Wind speed | Interpretation |
|---|---:|---:|---|
| 46041 Cape Elizabeth, WA | 11.8 °C | 17.0 m/s | Temperature present |
| 46027 St Georges, CA | MM | 12.0 m/s | Temperature unknown, wind present |

Both stations list a nominal sea-temperature sensor depth 2 m below water line. NDBC documentation defines WTMP as sea surface temperature in Celsius, real-time file timestamps UTC, MM as missing. Numeric wind is evidence of a reported wind field, not temperature-sensor uptime. These are distinct locations; a temperature presence test is NOT a quality or comparability certification.

**Sources:** [46041 feed](https://www.ndbc.noaa.gov/data/realtime2/46041.txt), [46027 feed](https://www.ndbc.noaa.gov/data/realtime2/46027.txt), [46041 station metadata](https://www.ndbc.noaa.gov/station_page.php?station=46041), [46027 station metadata](https://www.ndbc.noaa.gov/station_page.php?station=46027), [data dictionary](https://www.ndbc.noaa.gov/faq/measdes.shtml). These feeds change; downloadable case-data.json freezes the actual selected factual rows and their headers. Both stations are NDBC-owned. [NOAA public-domain guidance](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright); credited factual excerpts, no NOAA logo, endorsement or private observatory data.

## Use open ontology terms and an explicit scoped gate
- [W3C SOSA/SSN (2017 Recommendation)](https://www.w3.org/TR/vocab-ssn-2017/): Observation, observedProperty, hasFeatureOfInterest, resultTime, hasResult. Local mapping represents the report timestamp as resultTime; the underlying instrument sample window is not established.
- [NERC/BODC P01 TEMPPR01](https://vocab.nerc.ac.uk/collection/P01/current/TEMPPR01/): Temperature of the water body. Link the public concept IRI (not redistribute the vocabulary).
- [QUDT Degree Celsius](https://qudt.org/vocab/unit/DEG_C): numericValue and unit:DEG_C; reference identifier only.
- [W3C PROV-O](https://www.w3.org/TR/prov-o/): wasDerivedFrom to the original dataset. [SHACL](https://www.w3.org/TR/shacl/) for local presence and datatype shape; [SPARQL](https://www.w3.org/TR/sparql11-query/) optional join leaves missing result unbound.

## Architecture (proposed, not running at NOAA)
NDBC source feeds and station metadata → named source adapters (preserve station ID, UTC, WTMP token, unit, source URL) → mapped RDF/SOSA+QUDT (observed property P01; only assert Observation when result present; local TemperatureReport candidates for each row) → SHACL presence/type checks plus SPARQL evidence query → analyst report quoting source rows and explicitly withholding missing temperature.
Graph node/edge: TemperatureReport —stationId→ NDBC station; Report —resultTime→ UTC; valid Observation —observedProperty→ P01 TEMPPR01; Observation —hasResult→ QuantityValue —unit→ DEG_C; Report —wasDerivedFrom→ source URL. Optional GraphRAG narrates the validated answer, never fills missing values. GraphDB or other RDF store / Neo4j adapter could be selected in a pilot, not an existing connector claim.

**Question:** Which of these two source records reports a water temperature at 04:30 UTC?  
**Reproducible checked answer:** One of two. Cape Elizabeth 46041 = 11.8 °C; St Georges 46027 = unknown. Do not average across both, claim zero, infer sensor failure, or extrapolate time series. Local Node checker reads frozen raw row values and matching unit/timestamp. Original 17-triple Turtle projection parsed and SHACL run with existing N3/RDF validator; exactly one missing-result violation, on 46027. Actual RDFLib SPARQL query returns two station rows, 46027 unbound / 46041 11.8 °C; PySHACL independently reports exactly one missing result. Source shape intentionally reports a completeness gap; full marine QC, calibration, sensor identity and depth matching are additional acceptance checks.

**Buyer CTA:** Bring two approved sensor exports and one recurring reporting question; we can scope a pilot on source/time/unit preservation, reviewed mapping, quality gates and a reproducible answer. No assertion of NOAA or OOI being a T2K customer or deploying this pattern; no navigation/safety decision or forecast.
