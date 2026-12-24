# Finance | One obligor, different feeds, one reconciled exposure

**Card headline:** Stop counting the same exposure twice.  
**Buyer:** Counterparty-risk data owner, enterprise risk reporting, finance data governance, security-master steward.  
**Scenario:** At close, a risk analyst receives two feeds with a company name in one, a ticker-like alias in another. An overlapping record could appear in both; same obligor alone doesn't establish same position. The analyst needs a traceable exposure number and a conflict exception before sign-off.

## Real public reference facts

Apple Inc., SEC CIK **0000320193**, ticker AAPL; 2026 Form 10-K accession **0000320193-26-000026**, filed 2026-11-03 for fiscal year ended 2026-09-26. Checked 2026-12-24 UTC. [SEC filing index](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.html) and [filing](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm).

| Reported financial context | Period | Value |
|---|---|---:|
| Total assets (consolidated balance sheet) | 2026-09-26 | USD 404,548 million |
| Total assets (comparison column) | 2025-09-27 | USD 359,241 million |
| Total net sales (fiscal-year results) | year ending 2026-09-26 | USD 478,834 million |

These are public company-reported facts, not obligations to any particular institution, market exposure, creditworthiness or an investment recommendation. As a check of unit and period, reported assets change by USD 45,307 million; assets (instant) and sales (duration) are not added together.

## Fictional exposure exercise, not any actual position involving Apple

| Fictional source | Exact position ID | Display alias | CIK | Gross USD |
|---|---|---|---|---:|
| Desk ledger | POS-1 | Apple Inc. | 0000320193 | 1,200,000 |
| Risk feed | POS-1 | AAPL | 0000320193 | 1,200,000 |
| Desk ledger | POS-2 | Apple Inc | 0000320193 | 800,000 |

As-of 2026-12-23, same fictional global position-ID scheme, same gross USD amount definition, no FX/netting/collateral.

**Question:** "What is our total listed gross booked exposure to this exact issuer in the reviewed toy extract?"  
**Verified arithmetic:** naïve row sum USD 3.2m; deduplicated across exact position namespace, CIK, date, currency, measure and amount, **USD 2.0m across two distinct positions**, with both POS-1 sources retained. An entirely invented fourth row changing POS-1 to USD 1.3m triggers needs_review without a number. Missing/mismatched obligor, currency, or date also withholds the answer. No fuzzy merging on ticker or company name; CIK is scoped to SEC filer identity, not automatically the obligor, parent, subsidiary or LEI. In the exercise the obligor mapping is explicitly assumed reviewed.

## Why ontology instead of one flat table?

Obligor identity, legal entity, position, reporting date, currency/measure and provenance are different kinds of things. A position can appear in several reports without being two obligations. Public filing facts can enrich context without contaminating private exposure calculations. Business/legal ownership would require authoritative parent links and separately reviewed exposure aggregation rules.

## Proposed T2K architecture

1. **Source**: SEC EDGAR iXBRL filing reference + authorized ledger/risk extracts + licensed entity reference data if needed.
2. **Mapping**: SEC filer identity ↔ separately confirmed local counterparty key; FIBO business entity concept reference; position namespace, currency and observation period.
3. **Graph**: RDF/OWL legal entity/position/source observation, distinct measures and evidence edges. Property graph implementation (e.g., Neo4j) or RDF/GraphDB store; no guessed owl:sameAs.
4. **Validation**: SHACL shape proposed, exact keys, currency, as-of and measure completeness; quarantine conflicting duplicate positions. No unsupported FX conversion, netting or group exposure inference.
5. **Replay**: typed graph query or SPARQL-selected set + deterministic sum; evidence per position, versioned snapshot and arithmetic receipt; GraphRAG may explain source-to-result path, not determine the amount.
6. **Action**: risk steward accepts reconciliation or reviews exception before report publication; no trade, limit decision, eligibility or filing.

**Architecture graph:** Filing --reportedBy--> Filer(CIK); Filing --containsObservation--> FinancialFact(unit, asOf/period); ReviewedMapping --mapsFilerTo--> LocalCounterparty; Position --hasObligor--> LocalCounterparty; Position --hasGrossUSD--> Amount; Position --asOf--> Cutoff; SourceObservation --describes--> Position; ReconciledAnswer --derivedFrom--> SourceObservation. These are original story labels, not copied ontology properties.

## Standards and evidence of industry participation

FIBO (Financial Industry Business Ontology) has a publicly available MIT licensing and quarterly release cadence. Pinned public tag **master_2026Q3**, commit 2d73435a4419b66b7c9f44cb9763e35fe8ac7890; actual modules verify the class identifiers [Corporation](https://spec.edmcouncil.org/fibo/ontology/BE/LegalEntities/CorporateBodies/Corporation) and imported Commons [LegalEntity](https://www.omg.org/spec/Commons/Organizations/LegalEntity). Linked only; no axioms copied or imported. Distinguish SEC CIK from LEI, not equivalent. FIBO's public site lists Citigroup, Deutsche Bank, Goldman Sachs, State Street and Wells Fargo among development participants, not proof of a production implementation at those institutions or T2K adoption. [FIBO publisher](https://spec.edmcouncil.org/fibo/).

**Visible status:** Real public filing facts + independently checked fictional exposure calculation. T2K reference architecture proposed; no real ledger, live FIBO integration, regulatory reporting, credit decision or production proof executed.

**CTA:** Try a two-feed counterparty exposure reconciliation in a sandbox, with masked or synthetic positions.

## Source manifest

- [SEC filing index](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.html), [Apple 2026 Form 10-K](https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm), Consolidated Balance Sheets, Total assets line and Products and Services Performance, Total net sales line; checked 2026-12-24 UTC. Identifiers, dates, exact units and value locators in case-data.json.
- [SEC reuse FAQ](https://www.sec.gov/about/webmaster-frequently-asked-questions) explicitly states government-created and EDGAR public filing content can be accessed/reused free; selected facts only, no logos, CUSIP list, images or whole filing copied.
- [FIBO tagged public release](https://github.com/edmcouncil/fibo/tree/master_2026Q3), [repository MIT license at exact commit](https://github.com/edmcouncil/fibo/blob/2d73435a4419b66b7c9f44cb9763e35fe8ac7890/LICENSE). [LegalPersons module](https://github.com/edmcouncil/fibo/blob/2d73435a4419b66b7c9f44cb9763e35fe8ac7890/BE/LegalEntities/LegalPersons.rdf), SHA256 d55897f004e97c7ad355ca8800641805f3836338a1c9cdb58614c7b5ef5eb101, versionIRI https://spec.edmcouncil.org/fibo/ontology/BE/20251201/LegalEntities/LegalPersons/ . [CorporateBodies module](https://github.com/edmcouncil/fibo/blob/2d73435a4419b66b7c9f44cb9763e35fe8ac7890/BE/LegalEntities/CorporateBodies.rdf), SHA256 13bcc4c012154230cd00f775c3ec12f4cf29616e7c484f2b2b9f61f659dd3235, versionIRI https://spec.edmcouncil.org/fibo/ontology/BE/20251002/LegalEntities/CorporateBodies/ . Embedded MIT notices © 2013–2025 EDM Council, Inc. and Object Management Group, Inc.; repository license © 2020 Enterprise Data Management Council. Verified 2026-12-24 UTC. If distributing substantial fragments later preserve applicable notices and assess imports.
- Reproduce with `node finance/check.mjs` from industry-story-inputs. No network, account access or model. Only historical issuer context is real; every exposure row is invented.
