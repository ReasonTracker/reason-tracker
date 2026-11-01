import type { EpisodeScriptSpecInput } from "../episode-script/episodeScriptSpec";

const episode = {
	schemaVersion: 4,
	settings: {
		composition: {
			id: "Episode0001",
			fps: 60,
			width: 1920,
			height: 1080,
		},
	},
	script: [
		{
			type: "defaults.update",
			defaults: {
				"camera.move": {
					duration: 2,
				},
			},
		},
		{
			type: "media.add",
			key: "sunshineProtectionAct",
			offsetSeconds: 2,
			source: "media/sunshine-protection-act.png",
			layout: {
				x: 1020,
				y: 460,
				width: 100,
			},
			style: {
				zIndex: -1,
			},
			blocking: false,
		},
		{
			type: "media.update",
			key: "sunshineProtectionAct",
			offsetSeconds: 3,
			layout: {
				y: 370,
			},
			duration: 0.75,
			blocking: false,
		},
		{
			type: "media.update",
			key: "sunshineProtectionAct",
			offsetSeconds: 8,
			layout: {
				y: 460,
			},
			style: {
				opacity: "0",
			},
			duration: 0.75,
			blocking: false,
		},
		{
			type: "camera.cut",
			target: {
				offsetSeconds: 7,
				objects: [
					"argumentGraph/main",
				],
				"zoom%": 70,
				"x%": 0,
				"y%": -10,
			},
			blocking: false,
		},
		{
			type: "scoreboard.create",
			graph: "argumentGraph",
			layout: {
				x: 5,
				y: 5,
				height: 300,
				thermometerWidth: 100,
				numberWidth: 170,
			},
		},
		{
			type: "graph.create",
			key: "argumentGraph",
			layout: {
				x: 960,
				y: 540,
			},
			hideScores: true,
			mainClaim: {
				key: "main",
				text: [
					"☀️",
					"☀️ Permanent DST",
					"Choose permanent DST over permanent Standard Time",
					"The United States should choose permanent Daylight Saving Time rather than permanent Standard Time, ending seasonal clock changes. <small>Sunshine Protection Act.</small>",
				],
				textReveal: true,
				defaultConfidence: 0,
				reversible: true,
				reversedContent: [
					"🌙",
					"🌙 Permanent Standard Time",
					"Choose permanent Standard Time over permanent DST",
					"The United States should choose permanent Standard Time rather than permanent Daylight Saving Time, ending seasonal clock changes.",
				],
			},
			claims: [],
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 4,
				objects: [
					"argumentGraph/disruptsleep",
					"argumentGraph/main",
				],
			},
			blocking: true,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "disruptsleep",
			text: [
				"😴",
				"😴 Sleep disruption",
				"Clock changes disrupt sleep",
				"The twice-yearly clock changes disrupt sleep schedules.",
			],
			target: "main",
			side: "pro",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 4,
				objects: [
					"argumentGraph/implementationCosts",
					"argumentGraph/main",
				],
			},
			blocking: false,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "implementationCosts",
			text: [
				"💰",
				"💰 $0.5–1B cost",
				"$500M–$1B to implement",
				"$500 million to $1 billion to implement the change. <small>[ Projected for the comparable 2007 U.S. daylight saving time rule change. ]</small>",
			],
			target: "main",
			side: "con",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 4,
				objects: [
					"argumentGraph/oneTimeCost",
					"argumentGraph/main",
				],
			},
			blocking: false,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "oneTimeCost",
			text: [
				"⏳",
				"⏳ One-time cost",
				"One-time cost, lasting benefits",
				"There is a one-time cost associated with implementing the change but the benefits last for many years.",
			],
			target: { relevanceOf: "implementationCosts" },
			side: "pro",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 3,
				objects: [
					"argumentGraph/annualSavings",
					"argumentGraph/main",
				],
				"y%": 18,
			},
			blocking: true,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "annualSavings",
			text: [
				"💵",
				"💵 Annual savings",
				"Saves hundreds of millions yearly",
				"Saves Americans “hundreds of millions of dollars in value annually.",
			],
			target: "main",
			side: "pro",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 2,
				objects: [
					"argumentGraph/healthSafety",
					"argumentGraph/main",
				],
			},
			blocking: false,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "healthSafety",
			text: [
				"❤️",
				"❤️ Health & safety",
				"Improves health and safety",
				"Ending seasonal clock changes would improve health and safety on balance.",
			],
			target: "main",
			side: "pro",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 2,
				objects: [
					"argumentGraph/heartAttackMetaAnalysis2024",
					"argumentGraph/healthSafety",
				],
			},
			blocking: false,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "heartAttackMetaAnalysis2024",
			text: [
				"📈",
				"📈 +4% heart attacks",
				"2024 meta-analysis: +4% heart attacks",
				"A 2024 meta-analysis of 12 studies from 10 countries found about a 4% increase in myocardial infarction after the spring Daylight Saving Time transition.",
			],
			target: "healthSafety",
			side: "pro",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: 4,
				objects: [
					"argumentGraph/largeJamaHeartAttackStudy2025",
					"argumentGraph/healthSafety",
				],
				"zoom%": 70,
				"x%": -10,
				"y%": 0,
			},
			blocking: false,
		},
		{
			type: "graph.addClaim",
			graph: "argumentGraph",
			key: "largeJamaHeartAttackStudy2025",
			text: [
				"📊",
				"📊 No increase",
				"2025 U.S. study: no significant increase",
				"A 2025 U.S. study found no significant increase in myocardial infarction during Daylight Saving Time transition weeks.",
			],
			target: "healthSafety",
			side: "con",
		},
		{
			type: "camera.move",
			target: {
				offsetSeconds: +2,
				objects: [
					"argumentGraph",
				],
				"zoom%": 88,
				"y%": -6,
			},
			offsetSeconds: -2,
			duration: 4,
			blocking: true,
		},
		{ type: "wait", duration: 10 }
	],
} satisfies EpisodeScriptSpecInput;

export default episode;