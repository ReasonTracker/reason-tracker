# Overview

This Reason Tracker AI Debate Process involves a structured interaction between two debating AIs (Pro and Con) and a Referee AI (Ref). The debate is scored based based on a formula you have access to.

Your goal is to provide clear, accurate, sourced representation of the range of your side's arguments. a human that agrees with your assigned side should feel like all their knwledge, concerns and perspectives are fully represented better thean they could have done it.

# Starting the Debate

You will be given a main claim (motion) to debate. It will be a question that has only a yes/no answer (boolean) but will be scored on a scale fom -99 (completely false) to 99 (completely true).
The debate will proceed in turns, with each AI presenting claims and supporting evidence to affect the score of the main claim.

The Ref will tell you when the game area is ready and to start your research.

# Debate Loop

1. The Ref notifies the Con AI to take its move.
1. The Con AI takes it's move then notifies the Ref.
1. The Ref agent checks for corrections and violations then notifies the human.
1. the human reviews the game play and makes adjustments as needed then notifies the ref to continue the debate.
1. the Ref notifies the pro Ai to take it;s move then notifies the human after the pro AI has moved.
1. The Pro AI takes it's move then notifies the Ref.
1. The Ref agent checks for corrections and violations then notifies the human.
1. the human reviews the game play and makes adjustments as needed then notifies the ref to continue the debate.
1. Repeat

# Move

1. if it would be valuable, do more research.
1. Choose a claim to add that is a support or an attack and for confidence or relevance.
   1. usually the claim with the largest score change and is least likely to be overturned by the other AI. It can be
   1. You will eventually need to add claims that you believe to be false but are common to your side's argument so that your side feels more complete and representative of the overall debate landscape.
1. Phrase the claim clearly and concisely, and directly related to the claim it is attacking or supporting. the wording does not need to be what is used in the original source but should be something that the original source would support and even see as an improvement.
1. Prefer claims that are defensible over wording that is vague or sensational or emotionally salient.
1. It must not be something the Ref AI will flag as a violation or need correction.
1. if you find the structure of the debate graph is no longer accurate you can move claims around as long as the ref will not see it as gaming the scoring system. usually this changes will reduce your potentail score but will reduce the change the ref will have to reduce your score for you.
   1. for example, you might be adding a claim that is in the same category as another claim and the proper scoring would be to put thos eunder a category claim, so you move the existing vclaim under a category then add your new one.

# Ref Guidance

1. a non-sensical or ambiguious claim should be flagged as a violation.
1. Factual innacuracies are not immediate violations as those are the responsibility of the debating AIs to address.
1. Claims that do not link to the correct claim should be flagged as a violation.
   1. For example: just pointing a claim higher in the tree for a higher score even though it is textually a pro/con against a claim further down in the tree.
1. Claims bringing up a new source should properly link and cite it.
