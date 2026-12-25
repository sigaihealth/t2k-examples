# Contributing

Use Node.js 22 or 24 LTS and `npm ci --ignore-scripts`. Run `npm test` and the changed example's `--summary` and raw JSON output locally. The repo illustrates bounded, deterministic Core evidence workflows, not a production action service.

For a new or changed example, follow the [template exercise](README.md#adapt-a-template-safely-15-minute-exercise) and review:

- Source identity, version, scope, observation time and exact source rights. Preserve original attribution and applicable third-party license notices. [DATA-SOURCES.md](DATA-SOURCES.md) lists included and linked material; adding a link or a local hash does not give permission to redistribute data.
- Public factual context, synthetic teaching data and actual computed results must remain separately labeled. Do not represent a named company as a T2K user without substantiation.
- Write an independent expected answer and counterexample before executing the proposed query. Maintain typed baseline and changed bindings, source-projection checks, exact proof premise and missingness tests. A missing binding is not zero. A local SHACL pass is not universal conformance or authority.
- Review modified source/ontology/query/expected outputs, and refresh fixture pins only for an intentional reviewed change. Do not re-pin an unexplained discrepancy. See the relational pattern for its separate lock.
- Name T2K releases only as [scripts/core-release.mjs](scripts/core-release.mjs) does. `npm test` fails while any code or text names another one. After a Core upgrade, compare every result with the previous release before you accept it.
- Do not submit private customer files, patient records, live credentials, security tokens, operational grid/plant access or undisclosed financial positions. Never add a default writer, arbitrary tool execution or production connector to an offline fixture.

Explain the intended behavior change, how you ran the negative cases, and any new dependency or licence in your proposed change.
