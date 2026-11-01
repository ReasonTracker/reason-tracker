import { resolveClaimCardTextAlternatives, resolveClaimTextLevel } from "@reasontracker/components";
import type { DebateFrame } from "@reasontracker/engine/animation/DebateAnimationPlan.ts";
import type { PresentationClaimOccurrenceId } from "@reasontracker/engine/animationContracts.ts";

import type {
	CompiledClaimTextOpacities,
	CompiledEpisodeTimeline,
	CompiledSceneCamera,
	GraphPlayback,
} from "./compileEpisodeScript";
import { isCameraCut, resolveGraphViewScale, resolveSceneCameraBounds } from "./compileSceneCamera";
import { resolveGraphFrame, resolveGraphPlayback, resolveScreenFillFrame } from "./resolveGraphPlayback";

/** Seconds a claim takes to crossfade to a newly chosen text alternative. */
const CLAIM_TEXT_CROSSFADE_SECONDS = 0.4;
/** Relative frame-to-frame change in a claim's on-screen scale below which the claim counts as at rest. */
const AT_REST_SCALE_TOLERANCE = 1e-9;

type ClaimTextSurface = keyof CompiledClaimTextOpacities;

type ClaimTextSample = {
	levelCount: number
	/** Index of the longest alternative that is readable at `screenScale`. */
	readableLevel: number
	/** Screen pixels per claim card unit. */
	screenScale: number
	surface: ClaimTextSurface
};

type FrameSample = {
	claims: ReadonlyMap<PresentationClaimOccurrenceId, ClaimTextSample>
	/** A claim's text continues across consecutive frames only while they show the same graph. */
	graph: string
	hasScreenFill: boolean
};

type ClaimTrack = {
	claimId: PresentationClaimOccurrenceId
	/** Episode frame of the first sample. */
	from: number
	samples: ClaimTextSample[]
};

/**
 * Chooses the text alternative each claim shows on every frame and crossfades between choices.
 * Each authored change switches a claim's text at most once, straight to the alternative it ends on, and a camera cut
 * switches text instantly.
 */
export function compileClaimTextOpacities(
	episode: CompiledEpisodeTimeline,
	camera: CompiledSceneCamera,
): CompiledClaimTextOpacities {
	const samples = Array.from(
		{ length: episode.durationInFrames },
		(_, frame) => sampleFrame(episode, camera, frame),
	);
	const changeIndexes = resolveChangeIndexes(episode, camera);
	const cutFrames = new Set(camera.transitions.filter(isCameraCut).map((transition) => transition.from));
	const crossfadeFrames = Math.max(1, Math.round(CLAIM_TEXT_CROSSFADE_SECONDS * episode.composition.fps));
	// Each of the latest crossfade frames owns one smoothstep slice, so a switch eases in over the whole crossfade.
	const crossfadeWeights = Array.from(
		{ length: crossfadeFrames },
		(_, offset) => smoothStep((offset + 1) / crossfadeFrames) - smoothStep(offset / crossfadeFrames),
	);
	const opacities = {
		graph: samples.map((sample) => sample ? {} as Record<PresentationClaimOccurrenceId, readonly number[]> : undefined),
		screenFill: samples.map((sample) =>
			sample?.hasScreenFill ? {} as Record<PresentationClaimOccurrenceId, readonly number[]> : undefined
		),
	};
	for (const track of resolveClaimTracks(samples, cutFrames)) {
		const levels = resolveTrackLevels(track, changeIndexes, crossfadeFrames);
		track.samples.forEach((sample, index) => {
			opacities[sample.surface][track.from + index]![track.claimId] = resolveCrossfadeOpacities(
				levels,
				index,
				crossfadeWeights,
			);
		});
	}
	return opacities;
}

function sampleFrame(
	episode: CompiledEpisodeTimeline,
	camera: CompiledSceneCamera,
	frame: number,
): FrameSample | undefined {
	const playback = resolveGraphPlayback(episode, frame);
	if (!playback) {
		return undefined;
	}
	// Samples must use the same planner frames and view scales the playback surfaces render with.
	const cameraBounds = resolveSceneCameraBounds(camera, frame);
	const claims = sampleClaims(
		playback,
		resolveGraphFrame(playback),
		resolveGraphViewScale(episode, playback, cameraBounds),
		"graph",
	);
	const screenFillFrame = resolveScreenFillFrame({ cameraBounds, episode, playback });
	// A screen-fill claim settles into its graph, so its text continues across the handoff between surfaces.
	for (const [claimId, sample] of screenFillFrame ? sampleClaims(playback, screenFillFrame, 1, "screenFill") : []) {
		claims.set(claimId, sample);
	}
	return { claims, graph: playback.animation.graph, hasScreenFill: screenFillFrame !== undefined };
}

function sampleClaims(
	playback: GraphPlayback,
	frame: DebateFrame,
	viewScale: number,
	surface: ClaimTextSurface,
): Map<PresentationClaimOccurrenceId, ClaimTextSample> {
	return new Map<PresentationClaimOccurrenceId, ClaimTextSample>(Object.values(frame.claims).map((claim) => {
		const alternatives = resolveClaimCardTextAlternatives(
			claim,
			playback.animation.plan.options,
			playback.animation.hideScores,
			playback.animation.claimScoreVisibility[claim.claimId] ?? true,
		);
		const screenScale = viewScale * claim.scale;
		return [claim.id, {
			levelCount: alternatives.length,
			readableLevel: resolveClaimTextLevel(alternatives, screenScale),
			screenScale,
			surface,
		}];
	}));
}

/**
 * The authored change each episode frame belongs to. Each camera move starts a change, and so does each graph animation
 * unless a camera move leads into it or is still moving when it starts, which makes an add and its camera move one change.
 */
function resolveChangeIndexes(episode: CompiledEpisodeTimeline, camera: CompiledSceneCamera): number[] {
	const cameraMoves = camera.transitions.filter((transition) => !isCameraCut(transition));
	const changeStarts = [
		...cameraMoves.map((move) => move.from),
		...episode.graphAnimations
			.filter((animation) =>
				!cameraMoves.some((move) => move.from <= animation.from && animation.from <= move.from + move.durationInFrames)
			)
			.map((animation) => animation.from),
	].sort((left, right) => left - right);
	let changeIndex = 0;
	return Array.from({ length: episode.durationInFrames }, (_, frame) => {
		while (changeIndex < changeStarts.length && changeStarts[changeIndex]! <= frame) {
			changeIndex += 1;
		}
		return changeIndex;
	});
}

/** Splits each claim's samples into runs of consecutive frames that show the same graph with no camera cut between them. */
function resolveClaimTracks(
	samples: readonly (FrameSample | undefined)[],
	cutFrames: ReadonlySet<number>,
): ClaimTrack[] {
	const tracks: ClaimTrack[] = [];
	let openTracks = new Map<PresentationClaimOccurrenceId, ClaimTrack>();
	samples.forEach((sample, frame) => {
		const continuingTracks = sample && !cutFrames.has(frame) && samples[frame - 1]?.graph === sample.graph
			? openTracks
			: undefined;
		openTracks = new Map();
		for (const [claimId, claimSample] of sample?.claims ?? []) {
			let track = continuingTracks?.get(claimId);
			if (!track) {
				track = { claimId, from: frame, samples: [] };
				tracks.push(track);
			}
			track.samples.push(claimSample);
			openTracks.set(claimId, track);
		}
	});
	return tracks;
}

/**
 * The alternative a claim shows on each frame of its track. At rest it shows its readable alternative.
 * Each change switches at most once, to the alternative readable where the claim's movement in that change ends: a shrinking
 * claim switches up to one crossfade early, never before it starts moving, so the crossfade finishes by the frame its shown text
 * stops being readable, and a growing claim switches when that final text becomes readable. A claim that grows in as it appears
 * shows its final text from its first frame.
 */
function resolveTrackLevels(
	track: ClaimTrack,
	changeIndexes: readonly number[],
	crossfadeFrames: number,
): number[] {
	const { samples } = track;
	const levels = samples.map((sample) => sample.readableLevel);
	for (const movement of resolveMovements(track, changeIndexes)) {
		const startLevel = levels[movement.from - 1]!;
		const endLevel = samples[movement.to]!.readableLevel;
		if (endLevel > startLevel && movement.from <= crossfadeFrames) {
			levels.fill(endLevel, 0, movement.to + 1);
			continue;
		}
		const switchIndex = resolveSwitchIndex(samples, movement, startLevel, endLevel, crossfadeFrames);
		levels.fill(startLevel, movement.from, switchIndex);
		levels.fill(endLevel, switchIndex, movement.to + 1);
	}
	return delayOverlappingSwitches(
		levels.map((level, index) => Math.min(level, samples[index]!.levelCount - 1)),
		crossfadeFrames,
	);
}

/** Track index ranges over which the claim's on-screen scale changes, one per authored change; pauses within a change do not split it. */
function resolveMovements(
	track: ClaimTrack,
	changeIndexes: readonly number[],
): { changeIndex: number; from: number; to: number }[] {
	const movements: { changeIndex: number; from: number; to: number }[] = [];
	for (let index = 1; index < track.samples.length; index += 1) {
		const previousScale = track.samples[index - 1]!.screenScale;
		if (Math.abs(track.samples[index]!.screenScale - previousScale) <= AT_REST_SCALE_TOLERANCE * Math.abs(previousScale)) {
			continue;
		}
		const changeIndex = changeIndexes[track.from + index]!;
		const lastMovement = movements.at(-1);
		if (lastMovement?.changeIndex === changeIndex) {
			lastMovement.to = index;
		} else {
			movements.push({ changeIndex, from: index, to: index });
		}
	}
	return movements;
}

/** The track index where a movement's text switch starts, or the index after the movement when the text stays. */
function resolveSwitchIndex(
	samples: readonly ClaimTextSample[],
	movement: { from: number; to: number },
	startLevel: number,
	endLevel: number,
	crossfadeFrames: number,
): number {
	for (let index = movement.from; index <= movement.to; index += 1) {
		const readableLevel = samples[index]!.readableLevel;
		if (endLevel < startLevel && readableLevel < startLevel) {
			// The crossfade finishes on the first frame where the shown text is no longer readable.
			return Math.max(movement.from, index - crossfadeFrames + 1);
		}
		if (endLevel > startLevel && readableLevel >= endLevel) {
			return index;
		}
	}
	return movement.to + 1;
}

/**
 * Holds a switch that would start before the previous crossfade finishes, then switches straight to the latest level,
 * so at most two alternatives blend at once.
 */
function delayOverlappingSwitches(levels: readonly number[], crossfadeFrames: number): number[] {
	const shownLevels = [...levels];
	let switchIndex = Number.NEGATIVE_INFINITY;
	for (let index = 1; index < levels.length; index += 1) {
		if (levels[index] !== shownLevels[index - 1] && index - switchIndex >= crossfadeFrames) {
			switchIndex = index;
		} else {
			shownLevels[index] = shownLevels[index - 1]!;
		}
	}
	return shownLevels;
}

function resolveCrossfadeOpacities(
	levels: readonly number[],
	index: number,
	crossfadeWeights: readonly number[],
): number[] {
	const levelOpacities = new Map<number, number>();
	crossfadeWeights.forEach((weight, offset) => {
		// Frames before the track show its first level.
		const level = levels[Math.max(0, index - offset)]!;
		levelOpacities.set(level, (levelOpacities.get(level) ?? 0) + weight);
	});
	const opacities = new Array<number>(Math.max(...levelOpacities.keys()) + 1).fill(0);
	for (const [level, opacity] of levelOpacities) {
		opacities[level] = levelOpacities.size === 1 ? 1 : opacity;
	}
	return opacities;
}

function smoothStep(progress: number): number {
	return progress * progress * (3 - (2 * progress));
}
