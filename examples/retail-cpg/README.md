# Retail/CPG: trace receipt evidence to an example lot

[Industry story](https://t2k.ai/industries/retail-cpg/) · **Fictional data, runnable offline, no action authorization.**

The original illustrative evidence has four fictional stores, accepted receipts for product P-42 and recorded lot IDs where available. The ontology adds the named OWL property-chain relation `hasAcceptedReceiptLot = acceptedReceipt ∘ lot`. T2K Core derives and replays the exact two-premise lineage and axiom. Delivery and retry refer to the same accepted event, not two receipts. The classification remains bounded to this fixture: receipts are not necessarily current on-hand inventory.

| Store | Recorded lot for P-42 | Scenario classification |
|---|---|---|
| storeA | L-7 | Match |
| storeB | L-7 | Match |
| storeC | Missing | Unknown; review required |
| storeD | L-8 | Recorded non-match, not recall clearance |

Remove only `R2 lot L-7` in an isolated in-memory challenge. The conclusion `storeB hasAcceptedReceiptLot L-7` is lost and storeB becomes unknown; storeA remains supported and storeD retains its recorded other lot. No receipt, inventory, store, notification or other operational record is changed. The original SPARQL query explicitly filters product P-42, while the generic OWL relation establishes accepted-receipt lot lineage; for multi-product graphs, retain and validate the product filter through the associated receipt rather than inferring it from the derived store–lot edge alone. The provided SHACL shape checks required product, lot and event identifier on each receipt.

Run from the repository root after the locked installation:

```sh
npm ci
npm run example -- retail-cpg --summary
npm run example -- retail-cpg --json
node --test scripts/retail-proof-gate.test.mjs
```

The separate **Core-backed P-42 accepted-receipt review** is a deterministic
gate, not the diagnostic SELECT. It verifies the exact Core lineage against
the current local graph, independently checks direct proof rows, and requires
the selected chain's two exact asserted premises: the store's accepted-receipt
link and that receipt's lot. The same uniquely identified, typed receipt must
supply the exact named product P-42, a single nonempty event ID and a single
named lot; related local shape gaps, conflicting or missing fields, ambiguous
store ownership, or an event ID reused on another subject withhold the outcome.
A generic inferred store–lot edge for another product cannot support this gate.

The JSON reports the fixed four store subjects, `review_candidate`,
`scoped_recorded_nonmatch`, or `unknown`. Its supported rows include the
selected receipt, event ID, lot, distinct delivery-reference IDs, and replayed
premises. Store A's delivery and retry refer to **one** accepted receipt R1,
not two accepted receipts; repeated identical RDF statements do not inflate
the selected receipt count. Multiple accepted receipts or conflicting delivery
references are deliberately unresolved in this single-receipt teaching gate,
rather than generalized into a store inventory calculation. Missing data
produces a reason and no lot or proof. Removing R2's lot changes only store B's
outcome to unknown; the old proof and tampered proof are rejected.

The gate does not verify stock on hand, event-history completeness, actual
product identity, source truth, or any action authorization. It is separate
from the existing two-domain 14-case `benchmark:evidence` regression.

## Public evidence and rights

- [Historical FDA-hosted One Frozen LLC announcement, September 10, 2025](https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/one-frozen-llc-voluntarily-recalls-good-gathertm-southwest-style-burrito-bowl-blend-frozen-12oz-bags): selected factual identifiers, not copied statement text, photographs, logos or proprietary inventory data. The historical notice was marked completed and terminated at the original story check; it is not a current consumer alert.
- [openFDA food-enforcement API](https://open.fda.gov/apis/food/enforcement/) and [license/terms](https://open.fda.gov/license/): references only; no API data downloaded or redistributed.
- [GS1 EPCIS/CBV 2.0.1 normative artifacts](https://ref.gs1.org/standards/epcis/artefacts) and [EPCIS FAQ](https://epcisworkbench.gs1.org/ui/faq): linked reference concepts, not redistributed standards or GS1 certification.

`public-reference-facts.json` contains selected attributed historical identifiers, separate from the fictional P-42/L-7 RDF and not used by the runner. No live stock data, recall automation, current consumer advice, production inventory, EPCIS adapter parity or certification is demonstrated. Real inventory completeness, lots, returns and human safety decisions require independent review.
