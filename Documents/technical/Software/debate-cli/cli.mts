import { randomUUID } from "node:crypto";
import {
	closeSync,
	existsSync,
	fstatSync,
	openSync,
	readFileSync,
	readSync,
	renameSync,
	unlinkSync,
	writeFileSync,
	writeSync,
} from "node:fs";
import {
	applyClaimUpdateCommand,
	applyClaimDeleteCommand,
	applyConfidenceClaimAddCommand,
	applyDebateCreateCommand,
	applyDebateUpdateCommand,
	applyRelevanceClaimAddCommand,
} from "../engine/src/debate-core/applyDebateCommand.ts";
import {
	applyConnectorConnectCommand,
	applyConnectorDisconnectCommand,
	applyConnectorUpdateCommand,
} from "../engine/src/debate-core/applyConnectorCommand.ts";
import type { ClaimId } from "../engine/src/debate-core/Claim.ts";
import type { ConnectorId } from "../engine/src/debate-core/Connector.ts";
import type { DebateCore } from "../engine/src/debate-core/Debate.ts";
import { debateCommandSchema } from "../engine/src/debate-core/Commands.ts";
import { resolveCyclesFromDebateCore } from "../engine/src/scoring/resolveCyclesFromDebateCore.ts";
import { newId } from "../engine/src/debate-core/newId.ts";

const maximumGeneratedIdCount = 10;

const graphFileUrl = new URL("./graph.json", import.meta.url);
const commandLogFileUrl = new URL("./commands.jsonl", import.meta.url);
const recentMovesFileUrl = new URL("./recent-moves.jsonl", import.meta.url);
const pendingFileUrl = new URL("./pending.json", import.meta.url);

type PendingMove = {
	commandLogOffset: number
	entry: string
	graph: string
	recentMoves: string
};

function writeAtomically(fileUrl: URL, contents: string): void {
	const temporaryFileUrl = new URL(`./.${randomUUID()}.tmp`, import.meta.url);
	try {
		writeFileSync(temporaryFileUrl, contents, { flag: "wx" });
		renameSync(temporaryFileUrl, fileUrl);
	} finally {
		if (existsSync(temporaryFileUrl)) unlinkSync(temporaryFileUrl);
	}
}

function commandLogSize(): number {
	if (!existsSync(commandLogFileUrl)) return 0;
	const file = openSync(commandLogFileUrl, "r");
	try {
		const size = fstatSync(file).size;
		if (size > 0) {
			const lastByte = Buffer.alloc(1);
			if (readSync(file, lastByte, 0, 1, size - 1) !== 1 || lastByte[0] !== 10) {
				throw new Error("Command log has an incomplete final entry.");
			}
		}
		return size;
	} finally {
		closeSync(file);
	}
}

function finishPendingWrite(pending: PendingMove): void {
	const entry = Buffer.from(pending.entry, "utf8");
	const file = openSync(commandLogFileUrl, "a+");
	try {
		const appendedSize = fstatSync(file).size - pending.commandLogOffset;
		if (appendedSize < 0 || appendedSize > entry.length) {
			throw new Error("Command log does not match the pending move.");
		}
		const appended = Buffer.alloc(appendedSize);
		if (
			readSync(file, appended, 0, appendedSize, pending.commandLogOffset) !== appendedSize ||
			!appended.equals(entry.subarray(0, appendedSize))
		) {
			throw new Error("Command log does not match the pending move.");
		}
		let written = appendedSize;
		while (written < entry.length) {
			const count = writeSync(file, entry, written, entry.length - written);
			if (count === 0) throw new Error("Could not append the pending move to the command log.");
			written += count;
		}
	} finally {
		closeSync(file);
	}
	writeAtomically(graphFileUrl, pending.graph);
	writeAtomically(recentMovesFileUrl, pending.recentMoves);
	unlinkSync(pendingFileUrl);
}

if (existsSync(pendingFileUrl)) {
	const pending = JSON.parse(readFileSync(pendingFileUrl, "utf8")) as PendingMove;
	finishPendingWrite(pending);
	throw new Error("Recovered a previously interrupted move. No new input was processed.");
}

const args = process.argv.slice(2);
if (args[0] === "--ids") {
	const countText = args[1] ?? "";
	if (args.length !== 2 || !/^[1-9]\d*$/.test(countText)) {
		throw new Error(`--ids requires a decimal integer count from 1 to ${maximumGeneratedIdCount}.`);
	}
	const count = Number(countText);
	if (!Number.isSafeInteger(count) || count > maximumGeneratedIdCount) {
		throw new Error(`--ids requires a decimal integer count from 1 to ${maximumGeneratedIdCount}.`);
	}
	const output = Buffer.from(`${JSON.stringify(Array.from({ length: count }, () => newId()))}\n`);
	let written = 0;
	while (written < output.length) {
		const countWritten = writeSync(1, output, written, output.length - written);
		if (countWritten === 0) throw new Error("Could not write generated ids to stdout.");
		written += countWritten;
	}
	process.exit(0);
}

const input: unknown = JSON.parse(readFileSync(0, "utf8"));
if (!input || typeof input !== "object" || !("actorId" in input) ||
	typeof input.actorId !== "string" || !input.actorId.trim()) {
	throw new Error("actorId must be a non-empty string.");
}
if (!("commands" in input) || !Array.isArray(input.commands) || input.commands.length === 0) {
	throw new Error("commands must be a non-empty array.");
}
const commands = debateCommandSchema.array().parse(input.commands);

let debateCore: DebateCore | undefined;
const created: ({ claimId?: ClaimId; connectorId?: ConnectorId } | null)[] = [];
for (const [index, command] of commands.entries()) {
	try {
		if (command.type === "debate/create") {
			if (index !== 0) throw new Error("debate/create must be the first command in a move.");
			const applied = applyDebateCreateCommand({ command });
			debateCore = applied.debateCore;
			created.push({ claimId: applied.claimId });
		} else {
			switch (command.type) {
				case "confidence/claim/add": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					const applied = applyConfidenceClaimAddCommand({ debateCore, command });
					debateCore = applied.debateCore;
					created.push({ claimId: applied.claimId, connectorId: applied.confidenceConnectorId });
					break;
				}
				case "relevance/claim/add": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					const applied = applyRelevanceClaimAddCommand({ debateCore, command });
					debateCore = applied.debateCore;
					created.push({ claimId: applied.claimId, connectorId: applied.relevanceConnectorId });
					break;
				}
				case "confidence/connect":
				case "relevance/connect": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					const applied = applyConnectorConnectCommand({ debateCore, command });
					debateCore = applied.debateCore;
					created.push({ connectorId: applied.connectorId });
					break;
				}
				case "confidence/disconnect":
				case "relevance/disconnect": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					debateCore = applyConnectorDisconnectCommand({ debateCore, command });
					created.push(null);
					break;
				}
				case "connector/update": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					debateCore = applyConnectorUpdateCommand({ debateCore, command });
					created.push(null);
					break;
				}
				case "claim/update": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					debateCore = applyClaimUpdateCommand({ debateCore, command });
					created.push(null);
					break;
				}
				case "claim/delete": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					debateCore = applyClaimDeleteCommand({ debateCore, command });
					created.push(null);
					break;
				}
				case "debate/update": {
					debateCore ??= (JSON.parse(readFileSync(graphFileUrl, "utf8")) as { debateCore: DebateCore }).debateCore;
					debateCore = applyDebateUpdateCommand({ debateCore, command });
					created.push(null);
					break;
				}
				default:
					throw new Error("Unsupported command type.");
			}
		}
	} catch (error) {
		throw new Error(`Command ${index + 1} failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
	}
}
if (!debateCore) throw new Error("Move did not produce a debate.");

const result = resolveCyclesFromDebateCore(debateCore);
const scores = {
	claimScores: result.claimScores,
	claimScoresByRole: result.claimScoresByRole,
	connectorScores: result.connectorScores,
};

const entry = { actorId: input.actorId.trim(), recordedAt: new Date().toISOString(), debateId: debateCore.id, commands: input.commands, created };
const commandLogOffset = commandLogSize();
const recentMoves = existsSync(recentMovesFileUrl) ? readFileSync(recentMovesFileUrl, "utf8") : "";
if (!recentMoves && commandLogOffset > 0) throw new Error("Recent moves file is missing or empty.");
if (recentMoves && !recentMoves.endsWith("\n")) throw new Error("Recent moves file has an incomplete final entry.");
const recentEntries = recentMoves ? recentMoves.slice(0, -1).split("\n") : [];
const retainedEntries = recentEntries.filter((line) => {
	const recentEntry = JSON.parse(line) as { actorId?: unknown };
	if (!recentEntry || typeof recentEntry.actorId !== "string" || !recentEntry.actorId.trim()) {
		throw new Error("Recent moves file contains an invalid actorId.");
	}
	return recentEntry.actorId !== entry.actorId;
});
const serializedEntry = JSON.stringify(entry);
const pending: PendingMove = {
	commandLogOffset,
	entry: `${serializedEntry}\n`,
	graph: `${JSON.stringify({ debateCore, scores }, null, 2)}\n`,
	recentMoves: `${[...retainedEntries, serializedEntry].join("\n")}\n`,
};
writeAtomically(pendingFileUrl, JSON.stringify(pending));
try {
	finishPendingWrite(pending);
} catch (error) {
	throw new Error("Move was recorded for recovery; run the CLI again before submitting another move.", { cause: error });
}
