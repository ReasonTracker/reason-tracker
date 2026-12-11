import type {
    AddConfidenceClaimCommand,
    AddRelevanceClaimCommand,
    CreateDebateCommand,
    DeleteClaimCommand,
    UpdateClaimCommand,
    UpdateDebateCommand,
} from "./Commands.ts";
import type { ClaimContent, ClaimId } from "./Claim.ts";
import type {
    ConfidenceConnector,
    ConfidenceConnectorId,
    RelevanceConnector,
    RelevanceConnectorId,
} from "./Connector.ts";
import type { DebateCore } from "./Debate.ts";
import { assertDebateConnected } from "./assertDebateConnected.ts";
import { applyConnectorConnectCommand } from "./applyConnectorCommand.ts";
import { newId } from "./newId.ts";

export function applyDebateCreateCommand(args: {
    command: CreateDebateCommand;
    when?: Date;
}): { debateCore: DebateCore; claimId: ClaimId } {
    const claimId = args.command.mainClaim.id ?? newId<ClaimId>(args.when);
    return {
        debateCore: {
            ...args.command.debate,
            mainClaimId: claimId,
            claims: { [claimId]: { ...args.command.mainClaim, id: claimId } },
            connectors: {},
        },
        claimId,
    };
}

export interface AppliedConfidenceClaimAddCommand {
    debateCore: DebateCore
    claimId: ClaimId
    confidenceConnectorId: ConfidenceConnectorId
}

export function applyConfidenceClaimAddCommand(args: {
    debateCore: DebateCore;
    command: AddConfidenceClaimCommand;
    when?: Date;
}): AppliedConfidenceClaimAddCommand {
    const claimId = args.command.claim.id ?? newId<ClaimId>(args.when);
    const confidenceConnectorId = args.command.connector.id ?? newId<ConfidenceConnectorId>(args.when);
    const targetClaim = args.debateCore.claims[args.command.connector.targetClaimId];

    if (!targetClaim) {
        throw new Error(`Cannot add confidence claim to missing target claim: ${args.command.connector.targetClaimId}`);
    }

    if (args.debateCore.claims[claimId]) {
        throw new Error(`Cannot add claim with duplicate id: ${claimId}`);
    }

    if (args.debateCore.connectors[confidenceConnectorId]) {
        throw new Error(`Cannot add confidence connector with duplicate id: ${confidenceConnectorId}`);
    }

    const connector: ConfidenceConnector = {
        ...args.command.connector,
        id: confidenceConnectorId,
        source: claimId,
    };

    const applied = applyConnectorConnectCommand({
        debateCore: {
            ...args.debateCore,
            claims: {
                ...args.debateCore.claims,
                [claimId]: {
                    ...args.command.claim,
                    id: claimId,
                },
            },
        },
        command: { type: "confidence/connect", connector },
    });
    return {
        debateCore: applied.debateCore,
        claimId,
        confidenceConnectorId,
    };
}

export interface AppliedRelevanceClaimAddCommand {
    debateCore: DebateCore
    claimId: ClaimId
    relevanceConnectorId: RelevanceConnectorId
}

export function applyRelevanceClaimAddCommand(args: {
    debateCore: DebateCore;
    command: AddRelevanceClaimCommand;
    when?: Date;
}): AppliedRelevanceClaimAddCommand {
    const claimId = args.command.claim.id ?? newId<ClaimId>(args.when);
    const relevanceConnectorId = args.command.connector.id ?? newId<RelevanceConnectorId>(args.when);
    const targetConnector = args.debateCore.connectors[args.command.connector.targetConfidenceConnectorId];

    if (!targetConnector || targetConnector.type !== "confidence") {
        throw new Error(`Cannot add relevance claim to missing target confidence connector: ${args.command.connector.targetConfidenceConnectorId}`);
    }

    if (args.debateCore.claims[claimId]) {
        throw new Error(`Cannot add claim with duplicate id: ${claimId}`);
    }

    if (args.debateCore.connectors[relevanceConnectorId]) {
        throw new Error(`Cannot add relevance connector with duplicate id: ${relevanceConnectorId}`);
    }

    const connector: RelevanceConnector = {
        ...args.command.connector,
        id: relevanceConnectorId,
        source: claimId,
    };

    const applied = applyConnectorConnectCommand({
        debateCore: {
            ...args.debateCore,
            claims: {
                ...args.debateCore.claims,
                [claimId]: {
                    ...args.command.claim,
                    id: claimId,
                },
            },
        },
        command: { type: "relevance/connect", connector },
    });
    return {
        debateCore: applied.debateCore,
        claimId,
        relevanceConnectorId,
    };
}

export function applyClaimUpdateCommand(args: {
    debateCore: DebateCore;
    command: UpdateClaimCommand;
}): DebateCore {
    const patch = args.command.patch;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
        throw new Error("Claim patch must be an object.");
    }
    if (typeof patch.id !== "string" || !patch.id.trim() ||
        !Object.prototype.hasOwnProperty.call(args.debateCore.claims, patch.id)) {
        throw new Error(`Claim does not exist: ${String(patch.id)}`);
    }

    const claim = { ...args.debateCore.claims[patch.id]! };
    for (const [key, value] of Object.entries(patch)) {
        switch (key) {
            case "id":
                break;
            case "content":
                if (!isClaimContent(value)) throw new Error("Claim content must be a string or an array of strings.");
                claim.content = value;
                break;
            case "reversedContent":
                if (value == null) {
                    delete claim.reversedContent;
                } else if (isClaimContent(value)) {
                    claim.reversedContent = value;
                } else {
                    throw new Error(`Claim ${key} must be a string or an array of strings.`);
                }
                break;
            case "reversible":
                if (value == null) {
                    delete claim.reversible;
                } else if (typeof value === "boolean") {
                    claim.reversible = value;
                } else {
                    throw new Error("Claim reversible must be a boolean.");
                }
                break;
            case "defaultConfidence":
            case "defaultRelevance":
                if (value == null) {
                    delete claim[key];
                    break;
                }
                if (typeof value !== "number" || !Number.isFinite(value)) {
                    throw new Error(`Claim ${key} must be a finite number.`);
                }
                claim[key] = value;
                break;
            default:
                throw new Error(`Invalid claim patch field: ${key}`);
        }
    }

    return {
        ...args.debateCore,
        claims: {
            ...args.debateCore.claims,
            [patch.id]: claim,
        },
    };
}

function isClaimContent(value: unknown): value is ClaimContent {
    return typeof value === "string" ||
        (Array.isArray(value) && value.every((item: unknown) => typeof item === "string"));
}

export function applyClaimDeleteCommand(args: {
    debateCore: DebateCore;
    command: DeleteClaimCommand;
}): DebateCore {
    const claimId = args.command.claimId;
    if (typeof claimId !== "string" || !claimId.trim() ||
        !Object.prototype.hasOwnProperty.call(args.debateCore.claims, claimId)) {
        throw new Error(`Claim does not exist: ${String(claimId)}`);
    }
    if (claimId === args.debateCore.mainClaimId) throw new Error("Cannot delete the main claim.");

    const ownConnectors = Object.values(args.debateCore.connectors).filter((connector) => connector.source === claimId);
    const ownConfidenceIds = new Set(ownConnectors.filter((connector) => connector.type === "confidence").map((connector) => connector.id));
    const child = Object.values(args.debateCore.connectors).find((connector) =>
        connector.source !== claimId && (
            (connector.type === "confidence" && connector.targetClaimId === claimId) ||
            (connector.type === "relevance" && ownConfidenceIds.has(connector.targetConfidenceConnectorId))
        )
    );
    if (child) throw new Error(`Cannot delete claim ${claimId} while child claim ${child.source} exists.`);

    const claims = { ...args.debateCore.claims };
    const connectors = { ...args.debateCore.connectors };
    delete claims[claimId];
    for (const connector of ownConnectors) delete connectors[connector.id];
    const debateCore = { ...args.debateCore, claims, connectors };
    assertDebateConnected(debateCore);
    return debateCore;
}

export function applyDebateUpdateCommand(args: {
    debateCore: DebateCore;
    command: UpdateDebateCommand;
}): DebateCore {
    const patch = args.command.patch;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
        throw new Error("Debate patch must be an object.");
    }
    if (typeof patch.id !== "string" || !patch.id.trim() || patch.id !== args.debateCore.id) {
        throw new Error(`Debate does not exist: ${String(patch.id)}`);
    }
    for (const [key, value] of Object.entries(patch)) {
        if (key !== "id" && key !== "name" && key !== "description") {
            throw new Error(`Invalid debate patch field: ${key}`);
        }
        if (typeof value !== "string") throw new Error(`Debate ${key} must be a string.`);
    }

    return { ...args.debateCore, ...patch };
}