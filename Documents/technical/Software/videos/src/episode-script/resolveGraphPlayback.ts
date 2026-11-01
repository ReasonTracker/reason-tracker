import { resolveAnimationFrame, type DebateFrame } from "@reasontracker/engine/animation/DebateAnimationPlan.ts";

import type {
	CameraBounds,
	CompiledEpisodeTimeline,
	CompiledGraphAnimation,
	GraphPlayback,
} from "./compileEpisodeScript";
import {
	GRAPH_PHASES,
	SCREEN_FILL_GRAPH_PHASES,
} from "./episodeScriptConstants";

// These insets are composition-space margins for screen-fill scaling.
const SCREEN_FILL_HORIZONTAL_INSET = 180;
const SCREEN_FILL_VERTICAL_INSET = 150;

export function resolveGraphPlayback(
	episode: CompiledEpisodeTimeline,
	frame: number,
): GraphPlayback | undefined {
	let animation: CompiledGraphAnimation | undefined;
	for (const candidate of episode.graphAnimations) {
		if (candidate.from <= frame) {
			animation = candidate;
		}
	}
	if (!animation) {
		return undefined;
	}
	if (animation.screenFill) {
		return resolveScreenFillPlayback(animation, frame);
	}

	if (frame >= animation.from + animation.durationInFrames) {
		return { animation, stepId: "wave", stepProgress: 1 };
	}

	const lastAnimationFrame = Math.max(0, animation.durationInFrames - 1);
	const animationFrame = Math.min(lastAnimationFrame, Math.max(0, frame - animation.from));
	let accumulatedWeight = 0;
	let phaseStartFrame = 0;
	for (const [step, weight] of GRAPH_PHASES) {
		accumulatedWeight += weight;
		const phaseEndFrame = step === "wave"
			? lastAnimationFrame
			: Math.round(accumulatedWeight * lastAnimationFrame);
		if (animationFrame < phaseEndFrame || step === "wave") {
			const phaseDuration = phaseEndFrame - phaseStartFrame;
			return {
				animation,
				stepId: step,
				stepProgress: phaseDuration <= 0
					? 1
					: Math.min(1, Math.max(
						0,
						(animationFrame - phaseStartFrame) / phaseDuration,
					)),
			};
		}
		phaseStartFrame = phaseEndFrame;
	}

	return { animation, stepId: "wave", stepProgress: 1 };
}

/** The planner frame the graph surface shows for a playback. */
export function resolveGraphFrame(playback: GraphPlayback): DebateFrame {
	return playback.stepId
		? resolveAnimationFrame(playback.animation.plan, playback.stepId, playback.stepProgress)
		: playback.animation.plan.openingFrame;
}

/** The isolated screen-fill claim frame in composition pixels, or `undefined` when no screen fill is active. */
export function resolveScreenFillFrame({
	cameraBounds,
	episode,
	playback,
}: {
	cameraBounds: CameraBounds
	episode: CompiledEpisodeTimeline
	playback: GraphPlayback
}): DebateFrame | undefined {
	if (!playback.screenFill || !playback.animation.screenFill) {
		return undefined;
	}

	const targetFrame = resolveAnimationFrame(playback.animation.plan, "voila", 1);
	const targetClaim = Object.entries(targetFrame.claims).find(([, claim]) =>
		claim.claimId === playback.animation.screenFill?.claimId
	);
	if (!targetClaim) {
		throw new Error(`Screen-fill claim ${playback.animation.screenFill.claimId} is missing from its planner frame.`);
	}
	const [claimOccurrenceId, claim] = targetClaim;
	const cameraScale = episode.composition.width / cameraBounds.width;
	const destination = {
		scale: claim.scale * cameraScale,
		x: (claim.position.x - cameraBounds.minX) * cameraScale,
		y: (claim.position.y - cameraBounds.minY) * cameraScale,
	};
	const screenFill = {
		scale: Math.min(
			(episode.composition.width - (SCREEN_FILL_HORIZONTAL_INSET * 2)) / playback.animation.plan.options.claimWidth,
			(episode.composition.height - (SCREEN_FILL_VERTICAL_INSET * 2)) / playback.animation.plan.options.claimHeight,
		),
		x: episode.composition.width / 2,
		y: episode.composition.height / 2,
	};
	const progress = playback.screenFill.stage === "settle"
		? smoothStep(playback.screenFill.progress)
		: 0;
	return {
		...targetFrame,
		claims: {
			[claimOccurrenceId]: {
				...claim,
				opacity: 1,
				position: {
					x: interpolateNumber(screenFill.x, destination.x, progress),
					y: interpolateNumber(screenFill.y, destination.y, progress),
				},
				scale: interpolateNumber(screenFill.scale, destination.scale, progress),
			},
		},
		confidenceConnections: {},
		relevanceConnections: {},
	};
}

function resolveScreenFillPlayback(
	animation: CompiledGraphAnimation,
	frame: number,
): GraphPlayback {
	const screenFill = animation.screenFill;
	if (!screenFill) {
		throw new Error("Expected a screen-fill graph animation.");
	}
	let elapsedFrame = Math.max(0, frame - animation.from);
	for (const [stage, durationInFrames] of [
		["reveal", screenFill.revealDurationInFrames],
		["hold", screenFill.holdDurationInFrames],
		["settle", screenFill.settleDurationInFrames],
	] as const) {
		if (durationInFrames > 0 && elapsedFrame < durationInFrames) {
			return {
				animation,
				screenFill: { progress: elapsedFrame / Math.max(1, durationInFrames - 1), stage },
				stepProgress: 0,
			};
		}
		elapsedFrame -= durationInFrames;
	}
	for (const stepId of SCREEN_FILL_GRAPH_PHASES) {
		const durationInFrames = screenFill.graphPhaseDurationInFrames[stepId];
		if (durationInFrames > 0 && elapsedFrame < durationInFrames) {
			return {
				animation,
				stepId,
				stepProgress: elapsedFrame / Math.max(1, durationInFrames - 1),
			};
		}
		elapsedFrame -= durationInFrames;
	}
	return { animation, stepId: "wave", stepProgress: 1 };
}

function interpolateNumber(from: number, to: number, progress: number): number {
	return from + ((to - from) * progress);
}

function smoothStep(progress: number): number {
	const bounded = Math.max(0, Math.min(1, progress));
	return bounded * bounded * (3 - (2 * bounded));
}
