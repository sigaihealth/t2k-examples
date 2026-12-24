# Payer benefits: a reported allowance is not a remaining balance

This read-only example uses the **published `@t2kai/core@0.11.0` package**
for OWL/RDF lineage derivation, proof verification and comparison; N3 parses
local Turtle, rdf-validate-shacl checks original local shapes, and Oxigraph
executes fixed SPARQL. It is an original local teaching mapping of *two
separate informative HL7 FHIR® R5 standards examples*, not actual member
records, a coverage determination, clinical advice, adjudication engine,
payer deployment, HIPAA compliance or FHIR-conformance claim. There is no
link between the two public examples.

## Run from the repository root

```sh
npm ci
npm run example -- payer
npm test
```

Only package installation needs the registry; the example itself reads the
checked-in source-selected facts, ontology, shapes and query files. No API key,
network fetch, external model, patient record, graph write or payment action.
The shared runner must report no authorization. `example.json` declares actual
expected results before and after deleting a single exact asserted premise
from a separate in-memory copy. Empty query rows here mean unknown or
insufficient evidence, **not zero, denial or complete history**.

| Business question | Expected on supplied graph |
| --- | --- |
| What allowance does E2501 report for the cited dental item? | 2,000 SAR, category F3, individual, in-network, annual |
| What balance remains? | Unknown: no used amount, verified exact benefit period or complete history |
| Separate example R3500 payment field minus total benefit field? | +10.00 USD as an observed field difference only |

The data is constructed from selected public facts in `source-facts.json`
and each mapped record preserves its exact source URL, path and example date.
The original `ontology.ttl` creates a local class hierarchy for the published
example financial observations and declares
`story:isSourceOfMappedObservation owl:inverseOf prov:wasDerivedFrom`.
From the asserted E2501 observation → cited JSON page, **Core itself** must
derive the JSON page → mapped observation inverse fact with an explicit
derivation. That merely makes existing source provenance traversable; it
does not authenticate the source, infer usage or confer coverage.

The counterexample removes the one asserted E2501 provenance edge, not the
allowance value. The inverse conclusion must disappear in Core's impact
report, the original proof cannot replay on the changed graph, SHACL fails
the required-source constraint, and the source-scoped allowance query
returns no row. The separate claim field gap remains supported on its own
unchanged source. The runner also rejects altered proof reports. Nothing is
written back to the original data.

## Source and reuse

- [HL7 FHIR R5, CoverageEligibilityResponse/E2501 (JSON, informative)](https://hl7.org/fhir/R5/coverageeligibilityresponse-example-benefits.json.html), generated specification version 5.0.0 (March 26, 2023); example created August 16, 2014; service date September 17, 2014. Exact path `/insurance/0/item/2/benefit/0/allowedMoney`: selected amount 2,000 SAR. No usedMoney at that path. [Official RDF representation](https://hl7.org/fhir/R5/coverageeligibilityresponse-example-benefits.ttl.html). Raw JSON checked 2026-12-24 UTC, exact SHA-256 `e6e355f7808d5bb543180459a13d26483a3a271eeb07e39c3a8ca173bdaf4af8`.
- [HL7 FHIR R5, ClaimResponse/R3500 (JSON, informative)](https://hl7.org/fhir/R5/claimresponse-example.json.html), separate example created August 16, 2014; payment date August 31, 2014; `/total/1/amount` 90.47 USD and `/payment/amount` 100.47 USD; line reason code ar002. Raw SHA-256 `4b65b3df2cbc3a04570ae9647d2a16395a6ca35577b5d3692d9dad339b56b8eb`. [Official RDF representation](https://hl7.org/fhir/R5/claimresponse-example.ttl.html). A reported payment field is not proof of actual payment or overpayment.
- [HL7 FHIR R5 license](https://hl7.org/fhir/R5/license.html): the specification is CC0 1.0; cite HL7 R5 and distinguish local derivatives from the standard. References to HL7® FHIR® are nominative, no HL7 endorsement; selected standards example facts only, no patient identifiers, external billing code sets or logos. Source payloads are linked, not copied. No HL7 ontology axioms imported.

For a separately authored **synthetic T2K Studio** trace (not these HL7
examples), see [Dental v3](https://studio.t2k.ai/workbench?sample=dental-v3&view=debugger).
A real payer implementation needs separately authorized and de-identified
data, scope and identity review, policy versions, verified benefit period and
complete usage history, contractual authority and security review. This
example must not automate eligibility, adjudication or payment.

The original standalone story queries are preserved in
`original-story-queries.json`. The executable `.rq` queries additionally pin
assumed source provenance where they make a supported result; this ensures
missing required provenance cannot produce a stale numerical answer.

HL7, FHIR and the FHIR [FLAME DESIGN] are the registered trademarks of Health Level Seven International and their use does not constitute endorsement by HL7. See the [HL7® FHIR® standard license](https://hl7.org/fhir/R5/license.html).
