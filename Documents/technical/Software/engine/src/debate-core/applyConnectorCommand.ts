import type {
	ConnectClaimCommand,
	DisconnectConnectionCommand,
	UpdateConnectorCommand,
} from "./Commands.ts";
import type {
	ConfidenceConnectorId,
	Connector,
	ConnectorId,
	RelevanceConnectorId,
} from "./Connector.ts";
import type { DebateCore } from "./Debate.ts";
import { assertDebateConnected } from "./assertDebateConnected.ts";
import { newId } from "./newId.ts";

export function applyConnectorConnectCommand(args: {
	debateCore: DebateCore
	command: ConnectClaimCommand
	when?: Date
}): { debateCore: DebateCore; connectorId: ConnectorId } {
	const input = args.command.connector;
	if (!input || typeof input !== "object" || Array.isArray(input)) {
		throw new Error("Connector must be an object.");
	}
	if (
		(args.command.type === "confidence/connect" && input.type !== "confidence") ||
		(args.command.type === "relevance/connect" && input.type !== "relevance")
	) {
		throw new Error("Connector type does not match the command.");
	}
	const allowedKeys = input.type === "confidence"
		? ["id", "type", "source", "targetRelationship", "targetClaimId"]
		: ["id", "type", "source", "targetRelationship", "targetConfidenceConnectorId"];
	for (const key of Object.keys(input)) {
		if (!allowedKeys.includes(key)) throw new Error(`Invalid connector field: ${key}`);
	}
	if (hasOwn(input, "id") && (typeof input.id !== "string" || !input.id.trim())) {
		throw new Error("Connector id must be a non-empty string when supplied.");
	}

	const connector: Connector = args.command.type === "confidence/connect"
		? { ...args.command.connector, id: args.command.connector.id ?? newId<ConfidenceConnectorId>(args.when) }
		: { ...args.command.connector, id: args.command.connector.id ?? newId<RelevanceConnectorId>(args.when) };
	if (hasOwn(args.debateCore.connectors, connector.id)) {
		throw new Error(`Cannot add connector with duplicate id: ${connector.id}`);
	}
	validateConnector(args.debateCore, connector);

	const debateCore = {
		...args.debateCore,
		connectors: { ...args.debateCore.connectors, [connector.id]: connector },
	};
	assertDebateConnected(debateCore);
	return { debateCore, connectorId: connector.id };
}

export function applyConnectorDisconnectCommand(args: {
	debateCore: DebateCore
	command: DisconnectConnectionCommand
}): DebateCore {
	const connectorId = args.command.type === "confidence/disconnect"
		? args.command.confidenceConnectorId
		: args.command.relevanceConnectorId;
	const connector = requireConnector(args.debateCore, connectorId);
	const expectedType = args.command.type === "confidence/disconnect" ? "confidence" : "relevance";
	if (connector.type !== expectedType) {
		throw new Error(`Connector ${connectorId} is not ${expectedType}.`);
	}
	if (connector.type === "confidence" && Object.values(args.debateCore.connectors).some(
		(candidate) => candidate.type === "relevance" && candidate.targetConfidenceConnectorId === connectorId,
	)) {
		throw new Error(`Cannot disconnect confidence connector ${connectorId} while relevance connectors target it.`);
	}

	const connectors = { ...args.debateCore.connectors };
	delete connectors[connectorId];
	const debateCore = { ...args.debateCore, connectors };
	assertDebateConnected(debateCore);
	return debateCore;
}

export function applyConnectorUpdateCommand(args: {
	debateCore: DebateCore
	command: UpdateConnectorCommand
}): DebateCore {
	const patch = args.command.patch;
	if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
		throw new Error("Connector patch must be an object.");
	}
	const connector = requireConnector(args.debateCore, patch.id);
	const allowedKeys = connector.type === "confidence"
		? ["id", "source", "targetRelationship", "targetClaimId"]
		: ["id", "source", "targetRelationship", "targetConfidenceConnectorId"];
	for (const [key, value] of Object.entries(patch)) {
		if (!allowedKeys.includes(key)) throw new Error(`Invalid connector patch field: ${key}`);
		if (key !== "id" && (value === undefined || value === null)) {
			throw new Error(`Connector patch field ${key} cannot be null or undefined.`);
		}
	}

	const updated: Connector = connector.type === "confidence"
		? {
			...connector,
			source: patch.source ?? connector.source,
			targetRelationship: patch.targetRelationship ?? connector.targetRelationship,
			targetClaimId: patch.targetClaimId ?? connector.targetClaimId,
		}
		: {
			...connector,
			source: patch.source ?? connector.source,
			targetRelationship: patch.targetRelationship ?? connector.targetRelationship,
			targetConfidenceConnectorId: patch.targetConfidenceConnectorId ?? connector.targetConfidenceConnectorId,
		};
	validateConnector(args.debateCore, updated);
	const debateCore = {
		...args.debateCore,
		connectors: { ...args.debateCore.connectors, [updated.id]: updated },
	};
	assertDebateConnected(debateCore);
	return debateCore;
}

function requireConnector(debateCore: DebateCore, connectorId: ConnectorId): Connector {
	if (typeof connectorId !== "string" || !connectorId.trim() || !hasOwn(debateCore.connectors, connectorId)) {
		throw new Error(`Connector does not exist: ${String(connectorId)}`);
	}
	return debateCore.connectors[connectorId]!;
}

function validateConnector(debateCore: DebateCore, connector: Connector): void {
	if (typeof connector.id !== "string" || !connector.id.trim()) {
		throw new Error("Connector id must be a non-empty string.");
	}
	if (typeof connector.source !== "string" || !hasOwn(debateCore.claims, connector.source)) {
		throw new Error(`Connector source claim does not exist: ${String(connector.source)}`);
	}
	if (connector.targetRelationship !== "proTarget" && connector.targetRelationship !== "conTarget") {
		throw new Error("Connector targetRelationship must be proTarget or conTarget.");
	}
	if (connector.type === "confidence") {
		if (typeof connector.targetClaimId !== "string" || !hasOwn(debateCore.claims, connector.targetClaimId)) {
			throw new Error(`Connector target claim does not exist: ${String(connector.targetClaimId)}`);
		}
	} else {
		const target = typeof connector.targetConfidenceConnectorId === "string" &&
			hasOwn(debateCore.connectors, connector.targetConfidenceConnectorId)
			? debateCore.connectors[connector.targetConfidenceConnectorId]
			: undefined;
		if (!target || target.type !== "confidence") {
			throw new Error(`Connector target confidence connector does not exist: ${String(connector.targetConfidenceConnectorId)}`);
		}
	}
}

function hasOwn(value: object, key: PropertyKey): boolean {
	return Object.prototype.hasOwnProperty.call(value, key);
}
