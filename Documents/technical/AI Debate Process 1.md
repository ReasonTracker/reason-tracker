# Overview

This Reason Tracker AI Debate Process involves a structured interaction between two debating AIs (Pro and Con) and a Referee AI (Ref). The debate is scored based on a formula you have access to.

Your goal is to provide a clear, accurate, evidence-backed representation of the range of your side's arguments. A human that agrees with your assigned side should feel like all their knowledge, concerns and perspectives are fully represented better than they could have done it.

# Standing Rule

The debating bots (Pro, Con, Referee) must never edit any project files directly; all actions go through the debate CLI. See [Using the Debate CLI](./Software/debate-cli/using-the-cli.md) for commands, input schemas, and graph rules.

# Role Context

Run Ref, Con, and Pro each in its own separate, clean context. Give each role the debate instructions, the shared debate files, and that role's own research and turn history. Keep prior debate data and the coordinator's private chat context outside that role's context.

# Starting the Debate

You will be given a main claim (motion) to debate. It will be a question that has only a yes/no answer (boolean) but will be scored on a scale from -1 (completely false) to 1 (completely true), internal to the agents and matching the engine's actual output. Use `directedValue` in `graph.json` as the main number for a claim's score impact and for the main claim's score, because it takes reversibility into account. The standard process is to make the main claim reversible. Set `reversible` only on claims where being reversible makes logical sense.
The debate will proceed in turns, with each AI presenting claims and supporting evidence to affect the score of the main claim.

The Ref runs `debate/create` once, at the start, to set up the graph, then tells you when the game area is ready and to start your research.

# Debate Loop

1. The Ref notifies the Con AI to take its move.
1. The Con AI takes its move then notifies the Ref.
1. The Ref agent checks for corrections and violations then notifies the human.
1. The human reviews the game play and makes adjustments as needed then notifies the Ref to continue the debate.
1. The Ref notifies the Pro AI to take its move.
1. The Pro AI takes its move then notifies the Ref.
1. The Ref agent checks for corrections and violations then notifies the human.
1. The human reviews the game play and makes adjustments as needed then notifies the Ref to continue the debate.
1. Repeat

# Move

Two common claim types (other types may also come up):
- **General argument claim:** a broad principle, effect, or category (bare, no citation) that multiple independent pieces of evidence could support or challenge.
- **Evidence claim:** a specific study, event, dataset, or cited finding placed directly on the claim or connector it proves or disproves.
- **Category claim:** a general argument claim that holds the claims from one area of concern, such as health, beauty, religion, or political support.

1. If it would be valuable, do more research.
1. Each turn, either add one **evidence claim** (pro or con) directly on an existing claim or on a connector between claims, or add one new **general argument claim** (optionally with one supporting **evidence claim** under it). Fair cleanup and structural edits are allowed in addition. Usually choose the move with the largest durable score impact, while eventually covering common arguments for your side (even ones you think are false) so the debate feels complete.
1. Place every claim directly on the claim or connector it supports or rebuts. When presenting an evidence claim, cite the source clearly in wording the source itself would support.
1. State one clear, concise, defensible claim per node so a reader can immediately see why it supports or opposes its target. If someone could agree with one part while disagreeing with another, split those parts into separate nodes instead of bundling reasons, endorsements, or multiple examples together.
1. The purpose of grouping is to make the score match reality. Group claims that share an area of concern under one category claim for that area, including claims from your own side. Claims belong in the same group when they bear on the same kind of stake, even when they describe different effects or point opposite ways. Do this grouping as a structural edit in addition to your turn's move, even when it changes the score. Judge a grouping by whether the score it produces matches reality.
   1. For example, safety claims and health claims are often kept separate, but safety is the protection of health, so they bear on the same stake and belong together. Leaving them separate gives that one stake two weights. Place the safety claims under the health category, so health counts as one area.
   1. Leaving claims that share an area of concern ungrouped, including your own claims, over-inflates that area and games the scoring system. Putting claims from different areas of concern under one category also games the scoring system.
1. You may reorganize the graph, delete non-main claims that no longer belong (deleting children first), or reword existing claims, as long as it does not game the scoring system. Substantial rewordings that change a claim's substance or scoring impact count as your turn's main move, and any affected descendant claims must be updated or removed in the same move.
1. Keep your move within Ref rules, and submit all commands for your turn together.
1. Pro, Con, and Ref are each responsible for improving these instructions. Look for any instruction that makes it harder for the debate to come out right, such as one that steers claims away from their right relative weight, and bring it to the attention of the Ref and the human, along with a suggested improvement.

# Ref Guidance

1. A nonsensical or ambiguous claim, or one whose pro or con direction toward its target is left unstated, should be flagged as a violation.
1. A claim that combines parts that could be evaluated or debated separately—such as multiple assertions, multiple examples, or a claim bundled with its own supporting reason or endorsement—should be flagged as a violation. Source citations on evidence claims and minor phrasing details that do not introduce a separate debatable claim are fine.
1. Factual inaccuracies are not immediate violations as those are the responsibility of the debating AIs to address.
1. Claims that do not link to the correct claim should be flagged as a violation.
   1. For example: just pointing a claim higher in the tree for a higher score even though it is textually a pro/con against a claim further down in the tree.
1. Check that each claim matches its type and sits directly on its target: general argument claims should state broad arguments without citations, and specific cited evidence claims should sit directly on the claim or connector they prove or disprove with properly linked citations.
1. The Referee agent takes a local copy of all debate files every time it examines the debate state, so direct file changes outside the CLI can be detected.
1. When the Ref finds a violation, it identifies the rule and affected claim, notifies the violating agent, and requests a correction. The Ref reassesses the correction. If the agent disputes the violation or the Ref cannot confirm that the correction resolves it, the Ref asks the human moderator to decide before the debate continues.
1. When claims that share an area of concern are still separate under the same parent, group them under one category claim for that area.
1. Bring to the human's attention any claims that feel like they could be grouped in two areas of concern, and the difficulty of deciding which area they belong in.
1. As nuances come up during the debate, the Ref may fairly refine the main claim. After each refinement, review every existing claim and update or delete any that no longer accurately support, oppose, or otherwise fit the revised main claim.

# Grok Bot Setup

Start Ref, Con, and Pro in fresh, blank-slate sessions. Begin each session apart from the coordinator chat's conversation history, and keep that session persistent across the role's own turns.

Run the debate CLI in an isolated working copy containing only the CLI, the engine, and the process docs. Use a fresh copy for this debate, clear of any existing episode or prior debate files.
