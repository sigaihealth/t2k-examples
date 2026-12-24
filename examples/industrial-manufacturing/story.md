# Industrial manufacturing | Trace quality evidence before releasing a batch

**Market card** · Quality engineering · Semiconductor and discrete manufacturing · Reference architecture + independent runnable proof

**When a quality engineer asks, “Which inspected operations have defensible evidence, and which need review?” raw logs alone cannot tell the whole story.** A machine history, inspection result and engineering record can refer to the same operation under different keys. A passing label without provenance, or a duplicate inspection ID, can mislead a release team. T2K's proposed architecture links the operation to its machine, source records and quality disposition, then preserves the limitations and source pointers behind each answer.

### Public evidence (not a T2K customer case)

- **59 GB / 1,332,161 production-event records.** A 2020 Bosch-coauthored study of surface-mount production evaluated these as the largest combined test dataset, and encoded 13/13 domain-expert questions over its virtual ontology. It reported the data integration effort at Bosch at roughly 70–80% versus 20–30% for analysis. This was SIB/Ontop, not T2K. [Paper, §§1,4.1–4.2](https://www.inf.unibz.it/~calvanese/papers/guze-etal-ISWC-2020.pdf).
- **1,567 independent semiconductor examples; 104 failure labels.** We checked the open 2008 UCI SECOM source: 590 raw signal columns per row, a separate timestamp/label file, 41,951 missing signal cells and all 1,567 rows containing at least one missing value. The repository reports 591 features; the source raw matrix has 590 signal columns, with a separate timestamp/label file. We report the raw count rather than resolve that difference by assumption. No root cause, machine identity, yield benchmark or Bosch association is inferred. [McCann & Johnston, UCI, CC BY 4.0](https://doi.org/10.24432/C54305). Reproducible `verify-secom.py`, source archive hash and `secom-summary.json` in package (raw archive not bundled; use original publisher URL).
- **3.1M welding spots / 389.42 GB / 46 machines:** the Bosch-coauthored 2023 SemCloud evaluation generated an anonymized simulated dataset based on a German welding factory because the real data were covered by an NDA. The numbers illustrate evaluated scale, not actual shared production rows, and do not measure T2K performance. [Paper, §4.1](https://iswc2023.semanticweb.org/wp-content/uploads/2023/11/142660376.pdf#page=12).

### Proposed architecture — six stages
1. **Read-only export:** MES/inspection reports, machine history, lab test CSV/JSON; keep immutable source bytes, snapshot ID, time, site and owner. Never pull private plant data in the demo.
2. **Mapping/identity:** normalize operation key, machine key, inspection-record key; review cross-system joins and original lexical values; reject missing or duplicated IDs, never merge silently.
3. **Ontology and typed RDF:** publish a customer-approved ontology revision, distinguish machine, operation, inspection evidence, label and source/time. Industry alignment candidates: published Resistance Spot Welding Ontology (RSWO 1.0.0) `ResistanceSpotWeldingOperation`, `WeldSpot`, `WeldProgram`, `Electrode`, `hasElectrode`, `belongsToProductionLine`; official namespace `http://www.rswo.org/muhyah/ontologies/2022/7/rswo#` (reference only, no binding asserted). The 2020 SMT paper also reports a model covering panels, boards and AOI failures. No conformance claim, no imported RSWO file in our fixture.
4. **SHACL + SPARQL:** check one machine/one inspection evidence per supplied operation in this bounded contract; query both bound and unbound evidence and separately flag duplicate source IDs and time mismatch. Evidence shape conformance is not quality approval.
5. **Proof packet:** source anchors + graph/shape/query hashes, raw declared labels, deterministic per-operation status and missing/duplicate evidence. A GraphRAG interface could propose a question; only the fixed SPARQL and deterministic evaluator decide this example. No actual GraphRAG run here.
6. **Human decision:** quality engineer reconciles disputed evidence, decides disposition and any release in the approved system. No automated release, control, prediction or writeback.

### Demonstrated independent fixture (not Bosch or SECOM records)

Original small RDF graph, 62 triples. Invented operation identities `w1`–`w4`, machine `machineA`, inspection evidence `e1/e2/e4/e4copy`. Example question: “What inspection label is supported by uniquely identified, attributed evidence at 2026-12-01 12:00 UTC?”

| Operation | Declared evidence | Output |
|---|---|---|
| w1 | I-001, row-1, pass | Pass record supplied, not release authorization |
| w2 | I-002, row-2, fail | Fail record supplied, not inferred root cause |
| w3 | No inspection | Unknown |
| w4 | Duplicate I-004 declared on separate evidence objects | Unknown, reconcile |

The fixed SELECT produces four rows. Structural SHACL flags missing inspection; separate identity and provenance checks flag duplicate/mislinked/future/missing/conflicting evidence. `verify.py` runs with RDFLib/pySHACL, asserts expected states and no graph modification, and emits a reproducible JSON receipt with SHA-256 hashes. The real SECOM aggregate proof is separate, not attached to those fictional operations. The actual Bosch plants' rows and their ontology files were not acquired.

**Design CTA:** “Bring one export. Trace one quality decision.” Link to existing Studio Workbench `https://studio.t2k.ai/workbench?sample=dental-v3&view=source` for local source mapping; use the standalone example in this repository; no operational decision or deployment is implied. Separate downloadable fixture/readme if published, label the example synthetic. **Not a Bosch partnership, endorsement, customer testimonial or verified customer ROI.**
