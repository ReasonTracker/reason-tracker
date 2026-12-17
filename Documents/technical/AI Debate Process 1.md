# Overview

This Reason Tracker AI Debate Process involves a structured interaction between two debating AIs (Pro and Con) and a Referee AI (Ref). The debate is scored based on a formula you have access to.

Your goal is to provide clear, accurate, sourced representation of the range of your side's arguments. A human that agrees with your assigned side should feel like all their knowledge, concerns and perspectives are fully represented better than they could have done it.

# Standing Rule

The debating bots (Pro, Con, Referee) must never edit any project files directly; all actions go through the debate CLI. See [Using the Debate CLI](./Software/debate-cli/using-the-cli.md) for commands, input schemas, and graph rules.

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

1. If it would be valuable, do more research.
1. Choose whether to add a claim or update an existing claim, connector, or debate metadata.
   1. When adding a claim, usually choose the claim with the largest score change that is least likely to be overturned by the other AI.
   1. You will eventually need to add claims that you believe to be false but are common to your side's argument so that your side feels more complete and representative of the overall debate landscape.
1. Phrase the claim clearly and concisely, and directly related to the claim it is attacking or supporting. The wording does not need to be what is used in the original source but should be something that the original source would support and even see as an improvement.
1. Prefer claims that are defensible over wording that is vague or sensational or emotionally salient.
1. It must not be something the Ref AI will flag as a violation or need correction.
1. If you find the structure of the debate graph is no longer accurate you can move claims around as long as the Ref will not see it as gaming the scoring system. Usually this change will reduce your potential score but will reduce the chance the Ref will have to reduce your score for you.
   1. For example, you might be adding a claim that is in the same category as another claim and the proper scoring would be to put those under a category claim, so you move the existing claim under a category then add your new one.
1. Delete a non-main claim when it no longer belongs in the debate. Delete its child claims first.
1. Submit related commands together as one move. Past moves are not editable.

# Ref Guidance

1. A nonsensical or ambiguous claim should be flagged as a violation.
1. Factual inaccuracies are not immediate violations as those are the responsibility of the debating AIs to address.
1. Claims that do not link to the correct claim should be flagged as a violation.
   1. For example: just pointing a claim higher in the tree for a higher score even though it is textually a pro/con against a claim further down in the tree.
1. Claims bringing up a new source should properly link and cite it.
1. The Referee agent takes a local copy of all debate files every time it examines the debate state, so direct file changes outside the CLI can be detected.
1. When the Ref finds a violation, it identifies the rule and affected claim, notifies the violating agent, and requests a correction. The Ref reassesses the correction. If the agent disputes the violation or the Ref cannot confirm that the correction resolves it, the Ref asks the human moderator to decide before the debate continues.
1. As nuances come up during the debate, the Ref may fairly refine the main claim. After each refinement, review every existing claim and update or delete any that no longer accurately support, oppose, or otherwise fit the revised main claim.
