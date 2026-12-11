# 📌 Debate Core

## Purpose

This folder owns the engine's debate domain contracts and command application.

## Owns

- claim, connector, and debate types
- semantic command payload contracts for debate mutations
- runtime schema for command payloads at untrusted boundaries
- application and validation of debate mutation commands
- branded identifier types for debate-core data

## Main Entrypoints

- `Commands.ts`
- `claimCommandSchemas.ts`
- `connectorCommandSchemas.ts`
- `debateCommandSchemas.ts`
- `Claim.ts`
- `Connector.ts`
- `Debate.ts`
- `applyDebateCommand.ts`
- `applyConnectorCommand.ts`

Zod schemas define command shapes; command application enforces graph-dependent rules.

## Change Here When

- you are shaping debate domain entity contracts
- you need to add or refine mutation command payloads
- engine code needs a shared debate-core type

## Do Not Change Here For

- shared render components
- Remotion composition wiring
- website publishing behavior

## Related Docs

- [Src](../📌README.md)
- [Engine](../../📌README.md)
