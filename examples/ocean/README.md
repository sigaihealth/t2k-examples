# Ocean observations: a missing reading is not zero

[Read the industry story](https://t2k.ai/industries/ocean/) · [T2K Core](https://github.com/sigaihealth/t2k-core)

Two actual NOAA buoy reports were observed at 04:30 UTC on December 24, 2026. One reported 11.8 °C; the other reported missing data (MM). The question is whether the reported temperature has traceable value and unit evidence.

## Run

From the repository root (Node >=20.10):

```sh
npm ci
npm run example -- ocean
```

The JSON output includes the source SHA-256, source-scoped SPARQL rows, SHACL report, Core's inferred conclusion with asserted premises, replay verification, and the effect of removing one assertion. Expected: 2 station rows, one temperature bound; one SHACL gap. Actual T2K Core 0.10.0 infers the local `reportedTemperatureUnit` relation via `sosa:hasResult / qudt:unit`. The exact original replay passes, modified proof fails, and removing the result link makes the selected conclusion unsupported. Both temperature fields become unbound; two validation gaps appear. The original raw records and graph remain unchanged.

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
