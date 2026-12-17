# Using the Debate CLI

From `Documents/technical/Software`, pipe one JSON object per move to the CLI:

```powershell
'{"actorId":"alice","commands":[{"type":"debate/create","debate":{"id":"debate-bike-lanes","name":"Bike lanes","description":""},"mainClaim":{"id":"claim-main-bike-lanes","content":"Build bike lanes","reversible":true}},{"type":"confidence/claim/add","claim":{"content":"Safer cycling"},"connector":{"type":"confidence","targetClaimId":"claim-main-bike-lanes","targetRelationship":"proTarget"}}]}' | vp exec node .\debate-cli\cli.mts
```

`actorId` is a self-reported, non-empty string; `commands` is a non-empty array. All command payloads are validated before any command runs; unknown fields are rejected. Commands run in order. Run `debate/create` once, at the start of the debate. `debate/create`, if present, must be first and replaces any existing graph; otherwise the move starts from `graph.json`. Do not run CLI invocations concurrently.

## Input

The Zod schemas define the validated commands: [claim](../engine/src/debate-core/claimCommandSchemas.ts), [connector](../engine/src/debate-core/connectorCommandSchemas.ts), and [debate](../engine/src/debate-core/debateCommandSchemas.ts).

Claim content is markdown; arrays are alternatives chosen by renderers based on space. Defaults apply only while the claim has no child claims. The main claim's id becomes `mainClaimId`. Updates require the existing claim or debate id and leave omitted fields unchanged. Set an optional claim field to `null` to remove it.

Connector sources and targets must exist. `targetClaimId` identifies a claim; `targetConfidenceConnectorId` identifies a confidence connector. Claim-add commands set `source` to the new claim's id. A patch's target field must match the existing connector type; its id and type cannot change. To change type, connect a new connector and disconnect the old one in the same move. Before disconnecting a confidence connector, update or disconnect any relevance connectors targeting it.

Every claim must remain connected to the main claim. Disconnecting or updating a connector cannot leave claims disconnected. Delete child claims first; `claim/delete` removes the claim and its connectors. The main claim cannot be deleted.

The CLI generates an id for any claim or connector whose id is omitted, and records generated ids in `created`. When a move has several commands and a later command refers to a claim or connector added earlier in the same move, request ids from the CLI's id generator before the move and put them in those commands as explicit ids. Run `vp exec node .\debate-cli\cli.mts --ids 3` (from `Documents/technical/Software`) to print a JSON array of 3 ids, for example `["uNeCIgvl82fv","uNeCIgvl82fw","uNeCIgvl82fx"]`; the count must be a decimal integer from 1 to 10. An id request writes no debate data. Duplicate claim ids or connector ids fail.

## Results and recovery

If a command or score calculation fails, the move is not saved. After a successful move, files next to `cli.mts` contain:

- `graph.json`: the graph and calculated scores. Use each claim's `directedValue` as its score; it accounts for whether the claim is reversible.
- `commands.jsonl`: one entry per move, with `actorId`, `recordedAt`, `debateId`, `commands`, and `created`. The `created` array aligns with `commands`: create records `claimId`, claim-add records `claimId` and `connectorId`, connect records `connectorId`, and update/delete/disconnect record `null`.
- `recent-moves.jsonl`: the latest entry per actor, in move order.

If an interrupted write leaves `pending.json`, the next invocation completes recovery and exits without processing new input. Submit the new move in a separate invocation.
