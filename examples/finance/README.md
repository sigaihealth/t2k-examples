# Finance: reconcile fictional overlapping position records

Public issuer context plus completely fictional exposure records. Apple Inc.
SEC CIK 0000320193, accession 0000320193-26-000026, filed 2026-11-03
for period ending 2026-09-26. The public filing reports total assets
USD 404,548 million (2026-09-26) and USD 359,241 million (2025-09-27),
and FY2026 sales USD 478,834 million. These are public historical
company-reported facts, **not the financial positions** in this exercise.

| Fictional source observation | Exact fictional position | Gross USD |
|---|---|---:|
| Desk ledger row 1 | POS-1 | 1,200,000 |
| Risk feed row 2 | POS-1 | 1,200,000 |
| Desk ledger row 3 | POS-2 | 800,000 |

Exercise assumes a reviewed fictional obligor crosswalk, exact shared
position namespace, one date and currency, no FX/netting/collateral.

## Run

From the repository root:

```sh
npm ci
npm run example -- finance
```

The shared runner validates local shapes and executes the declared SPARQL queries. The stable published Core
`@t2kai/core@0.10.0` computes and replays bounded OWL lineage for the local
ontology and exact RDF graph. No model, database or EDGAR login is required.

Independently run the source projection, SHACL validation and SPARQL:

```sh
cd examples/finance
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python verify.py
node check.mjs
```

Expected: 75 asserted source triples, three invented observations, two
normalized fictional positions and gross USD 2,000,000 instead of naive
USD 3,200,000. A separate public-assets.rq verifies actual reported asset
difference USD 45,307 million, not exposure. Source SHA and reconstructed
projection must match the checked snapshot; conflicting fictional amount,
missing amount or wrong currency fail SHACL before evaluation. Linked observation amount, ID, CIK, currency and date must match the normalized position even when the normalized amount itself is unchanged. Removing one of POS-1's two source links loses that particular inferred inverse but the remaining recorded link still supports the same diagnostic sum; this is not proof that all external observations have been collected.

## T2K Core inference

The original local OWL inverse of position→observation derives
`fictional/observation/fictional-risk-feed/2 describesFictionalPosition
fictional/position/POS-1` from the asserted source link. Both observations
retain their links to the same exact reviewed fictional position. Remove the
risk-feed observation link from a test graph and that exact inferred relation
disappears; replay against the altered graph fails. The other desk observation
still refers to POS-1. The inverse checks one provenance relation; it is not
proof of identity resolution, the numerical aggregate, or real exposure.

The SHACL/SPARQL questions operate separately on the independent asserted
projection. The public SEC filer and report facts remain separate from the
fictional-exposure class. CIK is a filer identifier, not an LEI or proof of
an obligor/group relationship. No guessed equivalence, source authority or
parent ownership.

## Source rights and limits

- [SEC 2026 Form 10-K index](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.html), [filing document](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm), observed 2026-12-24 UTC. Exact selected reported facts, units, periods and source locators in `case-data.json`. [SEC reuse FAQ](https://www.sec.gov/about/webmaster-frequently-asked-questions) permits reuse of EDGAR public filing content. No logos, images, CUSIP datasets, or whole filing copied.
- [Public FIBO master_2026Q3](https://github.com/edmcouncil/fibo/tree/2d73435a4419b66b7c9f44cb9763e35fe8ac7890) is a linked MIT reference, not copied or imported. Local ontology, shapes and queries are original and not a claim of FIBO conformance, ISO financial reporting or certification.
- All exposure rows, including the conflicting amount, are invented. No actual Apple/bank positions, creditworthiness, eligibility, investment or regulatory decision. No endorsement or T2K customer claim.
- Further details and evidence links in `story.md`.
