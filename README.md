# Lost Relay

**Find a lost item across lost-and-found desks, without anyone handing over their records.**
You describe what you lost once. Your assistant, running in your browser on your own AI
key, asks each desk's own agent (a subway operator, a bus company, a café chain, the
police) after you agree on a consent card. Each desk matches the report with its own code
and answers only "likely", "possible" or "no match". To collect, you answer a question
about the item in that desk's own window; your answer and contact details never reach the
chat.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).
Work in progress.

## What is here

| Path | What |
| --- | --- |
| `kit/desk/` | **Desk Kit**: a lost-and-found desk as an open agentic website. One `desk.json` per desk. |
| `desks/<id>/desk.json` | The four demo desks' data (generated, fictional operators on real Seoul place names) |
| `scripts/generate_demo_desks.py` | Generates the demo desks' data; hidden owner details are salted SHA-256 hashes |
| `scripts/build_desks.mjs` | Builds each desk into `dist/<id>/` and its agent network |
| `vendor/agentify-website/` | Runtime and build scripts from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (Apache-2.0), unchanged |
| `tests/` | Node tests for matching and owner checks |

## Run it

```bash
python3 scripts/generate_demo_desks.py --anchor 2026-12-14
node scripts/build_desks.mjs --local
node vendor/agentify-website/scripts/serve_site.mjs dist/hanbit-metro --port 8101
node --test "tests/*.test.mjs"
```

## Limits (so far)

- Desks are static sites, so their item list and the hashed owner details are public
  files. The owner check is a first filter before a counter visit with photo ID, not proof
  of ownership. A real desk would keep hidden details on its own server.
- Demo data only. No real person's information is used.

## License

MIT for this project's code. `vendor/agentify-website/` is Apache-2.0.
