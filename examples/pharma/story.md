# Pharma | Same medicine name, different product identities

**Card headline:** Don't merge two products just because their names match.  
**Buyer:** Global regulatory information management (RIM) lead, product-master-data steward, quality data owner.  
**Scenario:** An integration team is connecting ERP, product catalog and regulatory systems. One table groups medicine by brand, another uses a substance identifier, and a third differentiates presentation and package. A plausible match is not a safe instruction to merge. Before publishing a cross-system mapping, the steward needs exact identities and an explanation of any conflict.

## Real public data, not a customer case

Two public US drug listing records, checked **2026-12-24 UTC** from the openFDA NDC API (API last_updated 2026-12-23). Selected factual fields only; no label copy, product image or brand logo.

| Listing | Product NDC | Dosage form | Active ingredient and listed strength | Package NDCs |
|---|---|---|---|---|
| TYLENOL Regular Strength | 50580-496 | TABLET | acetaminophen, 325 mg/1 | 50580-496-60, 50580-496-98 |
| TYLENOL Regular Strength | 50580-458 | TABLET, FILM COATED | acetaminophen, 325 mg/1 | 50580-458-11, 50580-458-50 |

Both list labeler Kenvue Brands LLC, route ORAL, common UNII 362O9ITL9D and common RxCUIs 209387 and 313782, but different SPL set/version identifiers and product NDCs. No manufacturing site is provided; do not infer one. Listings are not FDA verification, approval, equivalence, interchangeability or guidance for care.

**Question:** "Should these catalog rows be merged into one product identity?"  
**Checked offline result:** two distinct listing identities; four package NDCs. Preserve the product distinction even though brand, active ingredient, strength and ingredient/concept identifiers overlap. A new entirely fictional catalog test row claiming NDC 50580-496 with the same SPL version but *500 mg/1, film coated* triggers needs_review rather than a merge. That row is invented, not a problem reported by Kenvue or FDA. Missing strength invalidates the relevant source projection; a diagnostic count of remaining supplied rows must not be confused with completeness.

## Runnable Core proof gate

For the exact four source-selected package identifiers, the current offline
example reports each recorded package-to-listing and listed-ingredient
association only after verifying the two exact source assertions and Core
property-chain derivation, an independent direct proof witness, unique typed
identity, source provenance fields and local SHACL. The baseline reports
four associations across the two distinct listings. A hypothetical removal
of the 50580-496-60 listing link makes that association explicitly unknown
even though local SHACL still passes and the diagnostic SELECT returns three
supplied links. It does not prove there are only three packages. This review
classification does not make a merge, clinical or regulatory decision.

Run `npm run example -- pharma --summary` from the public examples repository;
see [README](README.md) for the full JSON and adversarial regression command.

## Why an ontology

A single relational join keyed on display text or RxCUI does not distinguish product, ingredient, presentation, package and source revision. The shared semantic model can describe each separately, validate required fields and record reviewed crosswalks. NDCs identify US listed products/packages; mapping to ISO IDMP identities across jurisdictions requires separate reviewed rules, not blanket equivalence.

## Architecture labels (proposed T2K integration)

1. **Sources**: public NDC JSON + authorized ERP/RIM and packaging data + document revision.
2. **Mapping**: product listing (NDC + SPL version) ↔ formulation/ingredient (UNII) ↔ dosage form ↔ packages; IDMP-O concept reference; preserve jurisdiction and original source keys.
3. **Graph**: RDF/OWL identifiers and versioned source assertions; candidate mapping, not automatic owl:sameAs. Manufacturing site remains unknown.
4. **Validation**: proposed SHACL checks for required fields and declared shape; explicit exact identity and version conflict rules; no automatic unit conversion. Neo4j or GraphDB/RDF store adapter as deployment choice; SPARQL/typed graph query.
5. **Answer**: typed count and evidence spans, versioned replay receipt and missing-evidence abstention; GraphRAG optionally explains the result, never supplies the count.
6. **Action**: data steward reviews conflict, approves controlled product mapping or returns to source team; no writeback by demo.

**Architecture graph:** ProductListing --identifiedBy--> ProductNDC; ProductListing --recordVersion--> SPLVersion; ProductListing --containsIngredient--> Substance(UNII); ProductListing --hasStrength--> 325 mg/1; ProductListing --hasDoseForm--> TABLET vs FILM COATED; ProductListing --hasPackage--> PackageNDC; Listing --reportedBy--> Labeler; Assertion --derivedFrom--> NDC source URL/version. These are local mapping concepts, not claims that they are the exact OWL predicates of IDMP-O.

## Real reference ontology and adoption

Pistoia Alliance's public **IDMP-O 1.5.0** is verified at its actual source repository (not the cached older 1.4 search result), versionIRI dated 20260401, embedded MIT license. The release actually declares the following term IRIs, useful as references for a reviewed crosswalk:

- [MedicinalProduct](https://spec.pistoiaalliance.org/idmp/ontology/ISO/ISO11615-MedicinalProducts/MedicinalProduct)
- [PharmaceuticalProduct](https://spec.pistoiaalliance.org/idmp/ontology/ISO/ISO11615-MedicinalProducts/PharmaceuticalProduct)
- [Substance](https://spec.pistoiaalliance.org/idmp/ontology/ISO/ISO11238-Substances/Substance)
- [PharmaceuticalDoseForm](https://spec.pistoiaalliance.org/idmp/ontology/ISO/ISO11615-MedicinalProducts/PharmaceuticalDoseForm)
- [Strength](https://spec.pistoiaalliance.org/idmp/ontology/ISO/ISO11615-MedicinalProducts/Strength)
- [PackageItem](https://spec.pistoiaalliance.org/idmp/ontology/ISO/ISO11615-MedicinalProducts/PackageItem)

Only identifiers linked; no ontology axioms copied or imported; not a complete or certified IDMP mapping. Pistoia Alliance states pharmaceutical companies deploy IDMP-O for product master data, regulatory workflows and data quality. This is evidence of industry adoption of the **ontology**, not adoption of T2K or involvement of any company named in the data. Public source and attribution: [Pistoia Alliance project](https://pistoiaalliance.org/project/idmp-o/).

**Visible status:** Selected historical public listing fields, reproducible local SHACL/SPARQL and published Core 0.10.0 proof-gated associations over the local projection, with a fictional counterfactual evidence-gap test. The wider ERP/RIM architecture remains proposed; no live connector, source authenticity, clinical decision, production writeback or compliance certification claim.

**CTA:** Bring a product-master export and a regulatory identifier crosswalk to a sandbox reconciliation workshop.

## Source manifest

- [NDC 50580-496 API](https://api.fda.gov/drug/ndc.json?search=product_ndc:%2250580-496%22&limit=1), [NDC 50580-458 API](https://api.fda.gov/drug/ndc.json?search=product_ndc:%2250580-458%22&limit=1). See case-data.json exact SPL identifiers, source response hash, observation date and selected fields.
- Corroborating public label metadata: [DailyMed 50580-496](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=1622f694-4d63-4c56-8737-fae31f0ecfb7), [50580-458](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=01f41fae-4abb-4b96-ab09-a7d3dfc286cd). Citation only, no copied label text.
- [openFDA terms](https://open.fda.gov/terms/), [data licensing](https://open.fda.gov/license/), [NDC disclaimer](https://open.fda.gov/apis/drug/ndc/). FDA states CC0 generally unless exceptions; only factual fields reproduced. Trademark rights remain; don't imply affiliation. Attribution: Data provided by U.S. Food and Drug Administration (open.fda.gov).
- IDMP-O 1.5.0 [pinned source](https://github.com/Pistoia-Alliance-Inc/Pistoia-Alliance-Ontologies/blob/d867ac225db42a3c89116c19dfe9f4a3a261d447/IDMP-O/1.5.0/IdentificationOfMedicinalProductsOntology.rdf), SHA256 02a8d5ac8e99f1284014d453519b7ae419d4433ca45f6cc75028a89cbfa534e6. Embedded MIT notice © 2022–2026 EDM Association dba EDM Council, Inc. and Pistoia Alliance, Inc. VersionIRI https://spec.pistoiaalliance.org/idmp/ontology/20260401/IdentificationOfMedicinalProductsOntology/ . Checked 2026-12-24 UTC. If copying substantial ontology material later carry all license and attribution notices.
- Reproduction: `npm run example -- pharma --summary` from the public examples repository. No database, model, regulator integration or production write. Data fixture is a selected snapshot, not a complete NDC extract.
