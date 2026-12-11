# Debate CLI

The CLI reads a move as a JSON object with a non-empty `actorId` and a non-empty
`commands` array from standard input. The actor ID is self-reported. A move supports
`debate/create`, `confidence/claim/add`, and `relevance/claim/add` commands.

Commands are applied in order. If any command fails, the move is not saved.
`debate/create`, if present, must be first and creates or replaces the graph.
Otherwise the move starts with the existing graph. Supply an ID for any claim or
connector referenced by a later command in the same move. Command formats are
defined in [Commands.ts](../engine/src/debate-core/Commands.ts).

The CLI calculates scores after all commands succeed. It appends one entry per move
in `commands.jsonl`, containing the actor, UTC recording time, debate ID, commands,
and created IDs. Each `created` entry corresponds to the command at the same array
index. The final graph and scores are written to `graph.json`.

`recent-moves.jsonl` contains the latest move from each actor in move order. When
an actor moves again, the new move replaces that actor's previous entry.

The CLI uses `pending.json` to recover an interrupted update to these files.
When recovery occurs, the CLI exits without processing new input; submit the next
move in a separate invocation. Do not run multiple CLI invocations concurrently.

For example, from `Documents/technical/Software`:

```powershell
'{"actorId":"alice","commands":[{"type":"debate/create","debate":{"id":"debate-1","name":"Bike lanes","description":""},"mainClaim":{"id":"main","content":"Build bike lanes"}},{"type":"confidence/claim/add","claim":{"content":"Safer cycling"},"connector":{"type":"confidence","targetClaimId":"main","targetRelationship":"proTarget"}}]}' | vp exec node .\debate-cli\cli.mts
```
