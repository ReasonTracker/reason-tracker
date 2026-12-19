import { resolvePlannerOptions } from "@reasontracker/engine/animation/contracts.ts";
import { resolveSceneBounds } from "@reasontracker/engine/animation/buildAnimationStep.ts";
import { assertDebateConnected } from "@reasontracker/engine/debate-core/assertDebateConnected.ts";
import { debateCoreSchema, type DebateCore } from "@reasontracker/engine/debate-core/Debate.ts";
import { buildDebateFrame } from "@reasontracker/engine/layout/buildDebateFrame.ts";
import { resolvePresentationMath } from "@reasontracker/engine/layout/resolvePresentationMath.ts";
import { resolveDebateSceneGeometry } from "@reasontracker/engine/scene-geometry/resolveDebateSceneGeometry.ts";

export function loadGraph(text: string) {
  const parsed: unknown = JSON.parse(text);
  const candidate = isRecord(parsed) && "debateCore" in parsed ? parsed.debateCore : parsed;
  const result = debateCoreSchema.safeParse(candidate);
  if (!result.success) {
    throw new Error(result.error.issues.map((issue) =>
      `${issue.path.join(".") || "debate"}: ${issue.message}`).join("\n"));
  }
  const debate = result.data;
  validateGraphReferences(debate);
  const math = resolvePresentationMath(debate);
  const options = resolvePlannerOptions();
  const frame = buildDebateFrame({ debateCore: debate, options, resolvedMath: math });
  const mainClaim = Object.values(frame.claims).find((claim) => claim.claimId === debate.mainClaimId);
  if (!mainClaim) throw new Error(`Main claim is missing from the graph: ${debate.mainClaimId}`);
  return {
    debate,
    frame,
    options,
    mainClaimScore: mainClaim.originalValue,
    bounds: resolveSceneBounds([frame], options.claimWidth, options.claimHeight),
    geometry: resolveDebateSceneGeometry({ frame, options }),
  };
}

export type ViewerGraph = ReturnType<typeof loadGraph>;

function validateGraphReferences(debate: DebateCore) {
  if (!Object.hasOwn(debate.claims, debate.mainClaimId)) {
    throw new Error(`Main claim does not exist: ${debate.mainClaimId}`);
  }
  for (const [id, claim] of Object.entries(debate.claims)) {
    if (id !== claim.id) throw new Error(`Claim key does not match its id: ${id}`);
  }
  for (const [id, connector] of Object.entries(debate.connectors)) {
    if (id !== connector.id) throw new Error(`Connector key does not match its id: ${id}`);
    if (!Object.hasOwn(debate.claims, connector.source)) {
      throw new Error(`Connector ${id} references a missing source claim: ${connector.source}`);
    }
    if (connector.type === "confidence") {
      if (!Object.hasOwn(debate.claims, connector.targetClaimId)) {
        throw new Error(`Connector ${id} references a missing target claim: ${connector.targetClaimId}`);
      }
    } else {
      const target = Object.hasOwn(debate.connectors, connector.targetConfidenceConnectorId)
        ? debate.connectors[connector.targetConfidenceConnectorId]
        : undefined;
      if (!target || target.type !== "confidence") {
        throw new Error(`Connector ${id} references a missing confidence connector: ${connector.targetConfidenceConnectorId}`);
      }
    }
  }
  assertDebateConnected(debate);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
