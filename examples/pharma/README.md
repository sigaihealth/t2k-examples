# Pharma: same medicine name, different listing identities

A small public-data example, not a clinical or regulatory system. Two selected
openFDA NDC API listings observed 2026-12-24 UTC (dataset update 2026-12-23)
share a brand, ingredient, strength and UNII/RxCUIs, but have different NDC
and SPL identity and dosage form.

| Product NDC | Dosage form | Listed ingredient/strength | Distinct package NDCs |
|---|---|---|---|
| 50580-496 | TABLET | acetaminophen, 325 mg/1 | 50580-496-60, 50580-496-98 |
| 50580-458 | TABLET, FILM COATED | acetaminophen, 325 mg/1 | 50580-458-11, 50580-458-50 |

## Run

From the repository root:

```sh
npm ci
npm run example -- pharma --summary
```

The shared runner validates local shapes and executes the declared SPARQL queries. The stable published Core
`@t2kai/core@0.11.0` computes and replays bounded OWL lineage for the local
ontology and exact RDF graph. No model, database or FDA login is required.

Independently run the source projection, SHACL validation and SPARQL:

```sh
cd examples/pharma
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python verify.py
node check.mjs
```

Expected: 47 asserted source triples, two distinct listing identities and
four package NDCs. Source SHA and reconstructed projection must match the
checked snapshot. Local SHACL checks fail for a fictional catalog conflict
or missing strength; no count when nonconformant.

## T2K Core inference

The original local OWL chain in `ontology.ttl` expresses a package's listed
ingredient by traversing the inverse of the listing→package link followed by
listing→ingredient. The published Core derives
`package/50580-496-60 listedIngredientOfPackage ingredient/362O9ITL9D`
from the actual two listing assertions (neither derived relation is
asserted). Removing the listing→package statement from a test copy removes
this conclusion; replay using the altered graph fails. The counterfactual query sees three rather than four package links, while the minimum-one-package shape still conforms. This is a diagnostic count of supplied links, not a claim of a complete package register; the original pinned JSON still reports four. This is evidence
of a listed relationship, not ingredient authenticity, clinical equivalence,
complete FDA data or verification of regulatory approval.

## Core-backed catalog review gate

A product-master steward can ask **which selected package NDC has a
source-supported assignment to which distinct listing and listed ingredient?**
This is a narrow, review-only mapping candidate, not a product merge or
certification. The shared runner exposes a separate `domainProofGate` for
both snapshots. The gate uses the actual Core 0.11.0 lineage and independently
verified direct proof query, not the diagnostic SPARQL count.

| Selected package NDC | Recorded product NDC (baseline) | After deliberately removing one source premise |
|---|---|---|
| 50580-458-11 | 50580-458 | reported_listing_association |
| 50580-458-50 | 50580-458 | reported_listing_association |
| 50580-496-60 | 50580-496 | **unknown** |
| 50580-496-98 | 50580-496 | reported_listing_association |

Each positive row requires the exact expected typed package and unique
product NDC/SPL listing identities, dosage form, strength, source URL,
checked/update dates and recorded response hash from the reviewed selected
local projection; one attributed listing and ingredient path; applicable local
SHACL checks; a unique **inferred**, depth-one Core property-chain conclusion
whose two premises are precisely the asserted listing→package and
listing→ingredient edges; and a separately verified direct Core proof witness.
Only then does it report the recorded listing, its listed ingredient, source
anchor and replayed premises. The shared name/ingredient/strength does not
collapse the two listing identities. The reviewed source inventory, rather
than only surviving RDF rows, determines the four package questions.

After the hypothetical loss of the listing→package link for 50580-496-60,
the independent asserted-view count falls from 4 to 3 and the minimum-one
package SHACL shape still conforms. The Core-backed gate explicitly withholds
the affected association; it does **not** interpret the remaining 3 links as
a complete package inventory. The unchanged three proofs remain reportable.
A missing ingredient or provenance field, conflicting identity/duplicate link,
changed typed source value, merely asserted conclusion, or absent proof
withholds the affected answer. A stale/tampered lineage report is rejected.
An unknown row contains only its requested package identifier and reason,
not a selected listing, ingredient, source citation or proof.

Use `npm run example -- pharma --json` for the full typed diagnostic bindings
and scope-bound Core proof report; use
`node --test scripts/pharma-proof-gate.test.mjs` from the repository root for
the additional positive, missing, conflicting and tamper regressions. The
existing two-domain, 14-outcome `npm run benchmark:evidence` contract is
unchanged; these pharma tests are separate.

The gate is intentionally limited to four selected historical package
identities. Source hashes are reported stored observations, not authentication
of original response bytes or a source completeness guarantee. The locally
reviewed snapshot lock and exact source projection checks remain unchanged.
No current listing status, regulatory approval, clinical interchangeability,
ingredient composition/authenticity, product equivalence, general identity
merge or production action is inferred. SHACL and diagnostic SPARQL execute
separately from bounded Core reasoning; all outputs remain `not_authorized`.

## Source rights and limits

- [openFDA NDC 50580-496](https://api.fda.gov/drug/ndc.json?search=product_ndc:%2250580-496%22&limit=1) and [50580-458](https://api.fda.gov/drug/ndc.json?search=product_ndc:%2250580-458%22&limit=1), exact selected fields, SPL versions, response digests and dates in `case-data.json`. Data provided by the U.S. Food and Drug Administration (open.fda.gov). [Usage/licensing](https://open.fda.gov/terms/) generally CC0 subject to exceptions and trademarks; selected factual fields only.
- [NDC disclaimer](https://open.fda.gov/apis/drug/ndc/): listing does not imply FDA verification, approval, coverage or treatment recommendation. Brand/reference names identify public records only; no logo, endorsement or affiliation.
- [Pistoia Alliance IDMP-O 1.5.0](https://github.com/Pistoia-Alliance-Inc/Pistoia-Alliance-Ontologies/blob/d867ac225db42a3c89116c19dfe9f4a3a261d447/IDMP-O/1.5.0/IdentificationOfMedicinalProductsOntology.rdf) is a linked public MIT reference, not copied or imported. All local ontology terms, axioms, shapes and queries are independently authored for this narrow fixture, not ISO IDMP or OWL 2 profile conformance.
- The mismatch test is explicitly invented; never redistributed as an FDA or manufacturer assertion. No real patient data, manufacturing-site identity, clinical advice, or automatic product-master writeback.
- Further details and evidence links are in `story.md`.
