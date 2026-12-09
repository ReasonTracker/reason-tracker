import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import {
	applyConfidenceClaimAddCommand,
	applyRelevanceClaimAddCommand,
} from "../engine/src/animation/applyDebateCommand.ts";
import { newId } from "../engine/src/animation/newId.ts";
import type { ClaimId } from "../engine/src/debate-core/Claim.ts";
import type { AddClaimCommand, CreateDebateCommand } from "../engine/src/debate-core/Commands.ts";
import type { DebateCore } from "../engine/src/debate-core/Debate.ts";
import { resolveCyclesFromDebateCore } from "../engine/src/scoring/resolveCyclesFromDebateCore.ts";

const graphFileUrl = new URL("./graph.json", import.meta.url);
const commandLogFileUrl = new URL("./commands.jsonl", import.meta.url);
const command = JSON.parse(readFileSync(0, "utf8")) as AddClaimCommand | CreateDebateCommand;

let debateCore: DebateCore;
if (command.type === "debate/create") {
	const mainClaimId = command.mainClaim.id ?? newId<ClaimId>();
	debateCore = {
		...command.debate,
		mainClaimId,
		claims: { [mainClaimId]: { ...command.mainClaim, id: mainClaimId } },
		connectors: {},
	};
} else {
	const stored = JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore };
	switch (command.type) {
		case "confidence/claim/add":
			debateCore = applyConfidenceClaimAddCommand({ debateCore: stored.debateCore, command }).debateCore;
			break;
		case "relevance/claim/add":
			debateCore = applyRelevanceClaimAddCommand({ debateCore: stored.debateCore, command }).debateCore;
			break;
		default:
			throw new Error("Unsupported command type.");
	}
}

const result = resolveCyclesFromDebateCore(debateCore);
const scores = {
	claimScores: result.claimScores,
	claimScoresByRole: result.claimScoresByRole,
	connectorScores: result.connectorScores,
};

appendFileSync(commandLogFileUrl, `${JSON.stringify(command)}\n`);
writeFileSync(graphFileUrl, `${JSON.stringify({ debateCore, scores }, null, 2)}\n`);
