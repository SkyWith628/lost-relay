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
| `kit/relay/` | **Lost Relay**, the seeker's site. Its assistant turns your words into a report and asks each desk's agent as a linked site. |
| `kit/desk/` | **Desk Kit**: a lost-and-found desk as an open agentic website. One `desk.json` per desk. |
| `desks/<id>/desk.json` | The four demo desks' data (generated, fictional operators on real Seoul place names) |
| `scripts/generate_demo_desks.py` | Generates the demo desks' data; hidden owner details are salted SHA-256 hashes |
| `scripts/build_desks.mjs` | Builds each desk into `dist/<id>/` and its agent network |
| `scripts/build_relay.mjs` | Builds Lost Relay into `dist/relay/`, with the four desks as linked sites (origins from `deploy.json`) |
| `vendor/agentify-website/` | Runtime and build scripts from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (Apache-2.0), unchanged |
| `tests/` | Node tests for matching, owner checks and the relay page |

## Run it

```bash
python3 scripts/generate_demo_desks.py --anchor 2026-12-14
node scripts/build_desks.mjs --local
node scripts/build_relay.mjs --local
node vendor/agentify-website/scripts/serve_site.mjs dist/relay --port 8080
node vendor/agentify-website/scripts/serve_site.mjs dist/hanbit-metro --port 8101   # 8102-8104 for the others
node --test "tests/*.test.mjs"
```

Open http://localhost:8080, add your own model key in the chat panel, and describe what you lost.

## Deploy

One Netlify site (base directory `sites/relay`) serves all five origins. `main` is Lost
Relay at https://lost-relay.netlify.app. Each desk has a branch of the same name
(`hanbit-metro`, `bluebus`, `daybreak-cafe`, `civic-police`) whose branch deploy is that
desk at `https://<desk>--lost-relay.netlify.app`, a separate origin. Branch deploys must be
on for those branches. After a change, push `main` to every branch:

```bash
for b in main hanbit-metro bluebus daybreak-cafe civic-police; do git push origin main:$b; done
```

## Linked sites

Lost Relay calls each desk's agent network at its own origin. Reads (`desk_info`,
`search_found`) are shared with any site; the pickup request (`request_pickup`) is a write
that only Lost Relay's origin may open, and it opens in the desk's own window.

| Desk | Network |
| --- | --- |
| Hanbit Metro (subway) | `hanbit_metro_desk` |
| Bluebus (bus) | `bluebus_desk` |
| Daybreak Café | `daybreak_cafe_desk` |
| Civic Police | `civic_police_desk` |

## Limits (so far)

- Desks are static sites, so their item list and the hashed owner details are public
  files. The owner check is a first filter before a counter visit with photo ID, not proof
  of ownership. A real desk would keep hidden details on its own server.
- Demo data only. No real person's information is used.

## License

MIT for this project's code. `vendor/agentify-website/` is Apache-2.0.
