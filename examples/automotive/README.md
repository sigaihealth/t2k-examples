# Automotive: trace an assembly to a suspect part lot

[Industry story](https://t2k.ai/industries/automotive/) · **Fictional data, runnable offline, no action authorization.**

The original illustrative evidence has four fictional assemblies. An assembly has a part, and accepted part evidence names the lot. The ontology adds the named OWL property-chain relation `containsPartFromLot = hasPart ∘ fromLot`. T2K Core derives this conclusion from the two asserted premises, records the supporting axiom/list cells, and replays the proof. Delivery and retry refer to the same accepted event: they do not add a second assembly or part.

| Assembly | Recorded lot | Scenario classification |
|---|---|---|
| ASSEMBLY-100 | LOT-A | Match |
| ASSEMBLY-200 | LOT-A | Match |
| ASSEMBLY-300 | Missing | Unknown; review required |
| ASSEMBLY-400 | LOT-B | Recorded non-match, not a safety clearance |

Remove only `ASSEMBLY-200 hasPart PART-02` in an isolated in-memory challenge. The `ASSEMBLY-200 containsPartFromLot LOT-A` conclusion must be lost; its classification becomes unknown, not safe. ASSEMBLY-100 and ASSEMBLY-400 retain their evidenced paths. The fixture and ontology are unchanged on disk. The original SPARQL path and SHACL minimum/maximum-one shape are provided for independent examination. A non-match here uses the bounded fictional single-path case, not a closed-world inference for real supply chains.

Run from the repository root:
```sh
npm run example -- automotive --summary
```
The runner independently verifies Core's full lineage replay and direct proof rows, then consumes the inferred `containsPartFromLot` relations in an assembly-specific review gate. A unique inferred lot, direct proof witness, and no local assembly shape gap are required. Baseline: 100 and 200 are review candidates; 300 is unknown; 400 is a scoped recorded nonmatch. With the premise removed, 200 becomes unknown and 100 remains a candidate. The JSON report exposes each retained conclusion and its derivations (no authorization); the diagnostic SELECT separately evaluates the asserted property path. Neither method makes a real recall or safety decision.

## Public evidence and rights

- [BMW Group and Catena-X announcement, April 24, 2024](https://newsroom.bmwgroup.com/global/bmw-group-enters-next-phase-with-catena-x-carbon-measurements-from-raw-material-through-to-end-product-modelled-in-a-data-chain-for-the-first-time): attributed factual summary of the reported carbon-footprint pilot involving the BMW iX kidney grille and related quality-data examples. No media, logos, supplier records or production data reproduced.
- [Eclipse SAMM specification](https://eclipse-esmf.github.io/samm-specification/snapshot/): linked reference only; no copied specification text. Aspect Models describe semantics, not runtime data.
- [Eclipse Tractus-X Batch aspect model 4.0.0](https://github.com/eclipse-tractusx/sldt-semantic-models/blob/main/io.catenax.industry_core.batch/4.0.0/Batch.ttl): upstream file declares CC-BY-4.0; linked, not redistributed. No compatibility claim.

`public-reference-facts.json` is a selected attributed factual summary, separate from the fictional RDF. It is not evidence for the synthetic answer and is not used by the runner. No actual BMW/Catena-X deployment, SAMM ingestion or interoperability, supplier assessment, vehicle-safety or recall clearance is demonstrated. Real identity, access/usage rights, provenance and completeness require independent review.
