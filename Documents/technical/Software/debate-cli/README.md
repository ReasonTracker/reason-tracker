# Debate CLI

The CLI reads a command as JSON from standard input. It supports `debate/create`,
`confidence/claim/add`, and `relevance/claim/add`. It appends each command to
`commands.jsonl` and writes the graph and scores to `graph.json` in this directory.

`debate/create` creates or replaces `graph.json`; add-claim commands read it first.
Command formats are defined in [Commands.ts](../engine/src/debate-core/Commands.ts).

For example, from `Documents/technical/Software`:

```powershell
'{"type":"debate/create","debate":{"id":"debate-1","name":"Bike lanes","description":""},"mainClaim":{"id":"main","content":"Build bike lanes"}}' | vp exec node .\debate-cli\cli.mts
```
