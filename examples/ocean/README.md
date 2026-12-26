# Ocean observations: a missing reading is not zero

[Read the industry story](https://t2k.ai/industries/ocean/) · [T2K Core](https://github.com/sigaihealth/t2k-core)

Two actual NOAA buoy reports were observed at 04:30 UTC on December 24, 2026. One reported 11.8 °C; the other reported missing data (MM). The question is whether the reported temperature has traceable value and unit evidence.

## Run

From the repository root (Node >=20.10):

```sh
npm ci
npm run example -- ocean --summary
```

The JSON output includes the source SHA-256, source-scoped SPARQL rows, SHACL report, Core's inferred conclusion with asserted premises, replay verification, and the effect of removing one assertion. Expected: 2 station rows, one temperature bound; one SHACL gap. Actual T2K Core 0.12.1 infers the local `reportedTemperatureUnit` relation via `sosa:hasResult / qudt:unit`. The exact original replay passes, modified proof fails, and removing the result link makes the selected conclusion unsupported. Both temperature fields become unbound; two validation gaps appear. The original raw records and graph remain unchanged.

### Core-backed reported-value gate

In addition to diagnostic SPARQL, the runner checks one exact frozen station/time record: the attributed source row, raw temperature token, observation property, unique linked quantity and typed decimal/unit must match. Core must infer the reported Celsius unit through the **same result node**, with replayed two-premise property-chain lineage and a separately verified direct proof. A global local-SHACL failure at a different report does not invalidate a separately supported report.

- **Station 46041**: historical reported 11.8 °C with that exact recorded quantity and unit link. The detailed JSON includes the frozen source-row hash and proof premises.
- **Station 46027**: unknown; the source reports MM, not zero and not a sensor failure diagnosis.
- **Evidence-removal challenge**: remove the 46041 result link; both answers are unknown, and no number is returned for the unsupported historical reading. The original source and asserted graph are unchanged.

This gates the recorded value, not independent measurement accuracy, complete source coverage, calibration, any current conditions or operational decisions. The local graph projection is not NOAA-published RDF. Use `--json` for the exact receipts, `--summary` for the concise view.

| File | Meaning |
|---|---|
| case-data.json | Frozen selected public factual rows and metadata |
| check.mjs | Separate source row checker (run `node examples/ocean/check.mjs`) |
| observations.ttl | Original local 17-triple projection |
| ontology.ttl | Local teaching property-chain axiom, not a standard import |
| shapes.ttl | Explicit presence and typing gate |
| presence.rq | Query using an optional value join |
| example.json | Reproducible expected results and exact proof removal |

## Source and reuse

NOAA National Data Buoy Center: [46041 Cape Elizabeth](https://www.ndbc.noaa.gov/station_page.php?station=46041), [46027 St Georges](https://www.ndbc.noaa.gov/station_page.php?station=46027), [data dictionary](https://www.ndbc.noaa.gov/faq/measdes.shtml), [NOAA public-domain guidance](https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright). Selected US federal factual observations from NDBC-owned stations, credited; live feeds rotate, so the included rows are frozen. No NOAA logo, endorsement or licensed third-party material.

Public standard/vocabulary references only: [SOSA/SSN 2017](https://www.w3.org/TR/vocab-ssn-2017/), [BODC P01 TEMPPR01](https://vocab.nerc.ac.uk/collection/P01/current/TEMPPR01/), [QUDT DEG_C](https://qudt.org/vocab/unit/DEG_C), [PROV-O](https://www.w3.org/TR/prov-o/). Local mapping and ontology are original and Apache-2.0 licensed, not an official NOAA model or compliance claim.

The presence check is not scientific QC, calibration, navigation guidance, a forecast, or a deployment at NOAA/OOI. Distinct sites are not averaged. A missing value is unknown, not zero, and is not proof of sensor failure.
