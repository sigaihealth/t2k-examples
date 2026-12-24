# Industrial manufacturing: trace inspection evidence

**Synthetic example, not a quality release decision.** The motivating public Bosch-coauthored studies and the independent UCI SECOM 2008 dataset summary are factual external evidence, not customer results, T2K performance measurements or data joined to this graph. `data.ttl` has 62 original fictional triples. The four supplied operations deliberately include a pass label, fail label, missing inspection, and duplicated inspection identifier. The added `ontology.ttl` is a narrow local OWL overlay, not a reproduction or implementation of RSWO, ISA-95 or any Bosch ontology.

From the repository root, after `npm ci`:

```sh
npm run example -- industrial-manufacturing
```

The shared runner uses the published `@t2kai/core@0.11.0` bounded OWL lineage API, a local RDF parser, SHACL and SPARQL. It must report:

- SHACL **not conformant**, because w3 has no inspection evidence. Do not treat conformance as global quality assurance.
- `question.rq`: 4 rows. The `w3` evidence is unbound. `duplicate-ids.rq`: I-004 occurs on **2 distinct evidence nodes**. A raw passing label in `w4` is not sufficient to clear the duplicate evidence.
- Target inferred fact, `e1 t:inspectedMachine machineA`, with an actual Core `propertyChain` proof via the exact asserted premises `e1 t:forOperation w1` and `w1 t:onMachine machineA`. Replay verifies the exact graph and proof; a tampered proof is rejected. Removing the first premise in a separate graph copy invalidates the inference; the earlier proof cannot replay against that changed graph. It does not mean the weld is defective or the machine safe. Original graph bytes remain unchanged.

The report now includes a Core-backed inspection review gate. Raw SPARQL w4 has a pass label but its duplicated I-004 is withheld (unknown); w1 pass-record-supplied, w2 fail-record-supplied, w3/w4 unknown. The gate requires unique ID, exact operation, source attribution, a timestamp no later than the pinned as-of, local shape checks and a replay-verified Core machine proof. Removing e1’s forOperation premise makes w1 unknown despite unchanged raw SELECT. No quality release or material safety claim.

Additional independent historical check of the evidence labels (not a Core result): optional `python3 -m venv .venv`, `.venv/bin/pip install -r requirements.txt`, `.venv/bin/python verify.py`. Expect `verified-result.json`: w1 pass record supplied, w2 fail record supplied, w3/w4 unknown; missing provenance, wrong operation, future observation and conflicting disposition mutations also fail closed. This checks the supplied evidence only, not actual product condition.

## Data and rights

- `data.ttl`, `ontology.ttl`, `shapes.ttl`, `question.rq`, `duplicate-ids.rq` are original synthetic fixtures. No customer or Bosch production data, ML prediction, dispatch, quality control, automated release or external API.
- Public context and exact source/license metadata: `story.md`, `sources.json`. RSWO 1.0.0 has conflicting file-level and repository-level licensing indicators; we link/reference only, and do not bundle or import the ontology.
- `secom-summary.json` is derived from McCann, M. & Johnston, A. (2008). **SECOM [Dataset].** UCI Machine Learning Repository. [DOI 10.24432/C54305](https://doi.org/10.24432/C54305), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No raw dataset is included. To independently check the public source, download its official `secom.zip` from the source manifest yourself, then run `python3 verify-secom.py /path/to/secom.zip`; exact archive hash is enforced. The count uses raw signal columns (590) rather than assuming the repository's reported 591 feature count matches the raw matrix. No data is sent to a model.

The quality engineer must review real identity, provenance, safety and release policy outside this example. The ontology proof demonstrates a relation in the supplied graph, not the truth or completeness of upstream facts.
