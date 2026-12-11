import type { ClaimId } from "./Claim.ts";
import type { ConfidenceConnector, ConfidenceConnectorId } from "./Connector.ts";
import type { DebateCore } from "./Debate.ts";

export function assertDebateConnected(debateCore: DebateCore): void {
	const confidenceByTarget = new Map<ClaimId, ConfidenceConnector[]>();
	const relevanceByTarget = new Map<ConfidenceConnectorId, ClaimId[]>();
	for (const connector of Object.values(debateCore.connectors)) {
		if (connector.type === "confidence") {
			const connectors = confidenceByTarget.get(connector.targetClaimId) ?? [];
			connectors.push(connector);
			confidenceByTarget.set(connector.targetClaimId, connectors);
		} else {
			const target = debateCore.connectors[connector.targetConfidenceConnectorId];
			if (!target || target.type !== "confidence") {
				throw new Error(`Relevance connector targets a missing confidence connector: ${connector.id}`);
			}
			const claims = relevanceByTarget.get(connector.targetConfidenceConnectorId) ?? [];
			claims.push(connector.source);
			relevanceByTarget.set(connector.targetConfidenceConnectorId, claims);
		}
	}

	const reachable = new Set<ClaimId>();
	const pending = [debateCore.mainClaimId];
	while (pending.length > 0) {
		const claimId = pending.pop()!;
		if (reachable.has(claimId)) continue;
		reachable.add(claimId);
		for (const connector of confidenceByTarget.get(claimId) ?? []) {
			pending.push(connector.source, ...relevanceByTarget.get(connector.id) ?? []);
		}
	}
	const disconnected = Object.values(debateCore.claims).find((claim) => !reachable.has(claim.id));
	if (disconnected) throw new Error(`Claim would be disconnected from the main claim: ${disconnected.id}`);
}
