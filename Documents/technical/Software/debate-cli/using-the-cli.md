# Using the Debate CLI

Agent-facing guide for submitting debate moves. Humans never run the CLI by hand.

## Running a move

Pipe one JSON object to standard input. The object has two fields:

- `actorId`: a non-empty string. The actor ID is self-reported. The CLI trims it and rejects a blank value.
- `commands`: a non-empty array. Each element is one of the three commands below.

Run it from `Documents/technical/Software`:

```powershell
'{"actorId":"alice","commands":[{"type":"debate/create","debate":{"id":"debate-1","name":"Bike lanes","description":""},"mainClaim":{"id":"main","content":"Build bike lanes"}},{"type":"confidence/claim/add","claim":{"content":"Safer cycling"},"connector":{"type":"confidence","targetClaimId":"main","targetRelationship":"proTarget"}}]}' | vp exec node .\debate-cli\cli.mts
```

## Commands

A move supports `debate/create`, `confidence/claim/add`, and `relevance/claim/add`. Any other `type` fails the move.

### `debate/create`

Creates the graph, or replaces the existing graph.

- `type`: `"debate/create"`.
- `debate`: debate metadata. `mainClaimId` is not an input; the CLI sets it from `mainClaim`.
  - `id`: string (`DebateId`). Required.
  - `name`: string. Required.
  - `description`: string. Required.
- `mainClaim`: the claim fields below. Required.

### `confidence/claim/add`

Adds a claim and a confidence connector. The CLI sets the connector's `source` to the new claim's id.

- `type`: `"confidence/claim/add"`.
- `claim`: the claim fields below. Required.
- `connector`:
  - `type`: `"confidence"`. Required.
  - `targetClaimId`: string (`ClaimId`). Required. The target claim must already be on the graph.
  - `targetRelationship`: `"proTarget"` or `"conTarget"`. Required.
  - `id`: string (`ConfidenceConnectorId`). Optional. Supply it when a later command in this move references the new connector.

### `relevance/claim/add`

Adds a claim and a relevance connector. The CLI sets the connector's `source` to the new claim's id.

- `type`: `"relevance/claim/add"`.
- `claim`: the claim fields below. Required.
- `connector`:
  - `type`: `"relevance"`. Required.
  - `targetConfidenceConnectorId`: string (`ConfidenceConnectorId`). Required. The target must already be a confidence connector on the graph.
  - `targetRelationship`: `"proTarget"` or `"conTarget"`. Required.
  - `id`: string (`RelevanceConnectorId`). Optional. Supply it when a later command in this move references the new connector.

### Claim fields

`mainClaim` and `claim` use the same create shape. `content` is one markdown string, or an array of markdown strings in any order that renderers choose between by available space.

- `content`: string or array of strings. Required.
- `id`: string (`ClaimId`). Optional. Supply it when a later command in this move references the new claim. On `debate/create`, this id becomes the debate's `mainClaimId`.
- `reversible`: boolean. Optional.
- `reversedContent`: string or array of strings. Optional.
- `defaultConfidence`: number. Optional. Starting confidence, used only while this claim has no child claims.
- `defaultRelevance`: number. Optional. Starting relevance, used only while this claim has no child claims.

## Ordering, failure, and explicit ids

Commands are applied in array order.

`debate/create`, if present, must be the first command. It creates or replaces the graph, and later commands in that move apply to the graph it just created. A `debate/create` in any other position fails the move.

When `debate/create` is absent, the move starts from the existing graph in `graph.json` and applies each command to that graph in order.

If any command fails, the move is not saved. The CLI writes nothing for that move.

The CLI generates an id only when `id` is omitted. A later command in the same move cannot see a generated id. Pass an explicit `id` on any claim or connector that a later command in the same move references. An id that is already on the graph fails that command.

## Output files

The CLI calculates scores after every command in the move succeeds. It writes these files next to `cli.mts`:

- `graph.json`: the final graph and scores (`debateCore` and `scores`).
- `commands.jsonl`: one JSON object per move, appended. Each object contains `actorId`, `recordedAt` (UTC), `debateId`, `commands`, and `created`. Each `created` entry corresponds to the command at the same array index. `debate/create` records `claimId` for the main claim. Each add command records `claimId` and `connectorId`.
- `recent-moves.jsonl`: the latest move from each actor, in move order, using the same object shape as `commands.jsonl`. When an actor moves again, the new move replaces that actor's previous entry.
- `pending.json`: crash recovery for an interrupted update to these files. When recovery runs, the CLI finishes that update and exits without processing new input. Submit the next move in a separate invocation.

Do not run multiple CLI invocations concurrently.
