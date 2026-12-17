---
name: repository-review
description: Run a repository architecture review, guideline-compliance review, or code-quality analysis when explicitly requested by the user.
---

# Repository Review

Run a review only in response to an explicit user request. Do not initiate or proactively offer these reviews. Run only the review the user requests; if the request does not identify a review, ask which one they want.

## AI Architecture Review

Assess whether repository documentation and structure help an agent find relevant context, understand the system, and avoid unnecessary exploration.

Focus on:
- Duplicate, overly wordy, stale, or conflicting documentation.
- Unclear ownership caused by overlapping docs.
- Missing entry points, unclear architecture boundaries, or misleading file names.
- Guidance that is overly prescriptive or likely to block useful judgment.

Report high-impact findings, suggested simplifications, unclear tradeoffs or questions, and one improvement to the review process.

## Repository Guideline Compliance Review

Assess whether the repository follows its documented rules, including prototype constraints, README patterns, and agent guidance.

Focus on:
- Rules that are duplicated, inconsistent, obsolete, or difficult to apply.
- Documentation that disagrees with actual structure or workflows.
- Guidance that is overly verbose or scattered.
- Missing documentation for conventions clearly used in practice.

Report compliance gaps, suggested changes, questions, and one improvement to the review process.

## Code Quality Analysis

Run `npx fallow --format json`. If the output is unclear, consult `fallow.tools`. Fix safe, obvious issues when confidence is high; consider `fallow fix --yes --format json`. Record unresolved questions for the developer team.
