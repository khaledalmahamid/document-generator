/* eslint-disable no-unused-vars */
/**
 * Document templates — returns Markdown strings with today's date pre-filled.
 */

const TEMPLATES = (() => {
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const year = new Date().getFullYear();

  return {
    // ── Generic Report ──────────────────────────────────────────
    generic: `# Report Title

**Date:** ${today}
**Author:** [Your Name]
**Version:** 1.0

---

## Executive Summary

Provide a brief overview of the report's purpose, key findings, and recommendations.

## 1. Introduction

Describe the background and context for this report.

## 2. Findings

### 2.1 Key Finding One

Describe the first key finding here.

### 2.2 Key Finding Two

Describe the second key finding here.

## 3. Analysis

Provide your analysis of the findings.

## 4. Recommendations

1. First recommendation
2. Second recommendation
3. Third recommendation

## 5. Conclusion

Summarize the report's conclusions here.

---

*This report was generated on ${today}.*
`,

    // ── Technical Report ────────────────────────────────────────
    technical: `# Technical Report: [System Name]

**Date:** ${today}
**Author:** [Author Name]
**Status:** Draft

---

## 1. Overview

Brief description of the technical system or feature being documented.

## 2. Architecture

### 2.1 System Design

Describe the high-level architecture of the system.

### 2.2 Component Overview

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Frontend  | React     | User interface |
| Backend   | Node.js   | REST API server |
| Database  | PostgreSQL | Persistent storage |
| Cache     | Redis     | Session / hot data |

## 3. Technical Specifications

### 3.1 Requirements

**Functional:**
- Requirement 1
- Requirement 2
- Requirement 3

**Non-functional:**
- Performance: response < 200ms at p99
- Availability: 99.9% uptime
- Security: OWASP Top 10 compliance

### 3.2 Implementation Notes

\`\`\`javascript
// Example configuration
const config = {
  version: '1.0.0',
  environment: 'production',
  features: {
    logging: true,
    metrics: true,
  },
};
\`\`\`

## 4. Testing

Describe testing strategy, coverage targets, and results.

| Test Type   | Coverage | Status |
|-------------|----------|--------|
| Unit        | 85%      | Pass   |
| Integration | 72%      | Pass   |
| E2E         | 60%      | Pass   |

## 5. Performance

Document benchmarks and profiling results.

## 6. Security Considerations

List identified risks and mitigation strategies.

## 7. Deployment

Describe deployment steps, environment variables, and rollback procedure.

---

*Document Version: 1.0*
`,

    // ── Meeting Notes ────────────────────────────────────────────
    meeting: `# Meeting Notes

**Date:** ${today}
**Time:** 10:00 AM – 11:00 AM
**Location:** [Meeting Room / Video Call Link]
**Facilitator:** [Name]

---

## Attendees

- [Name] – [Role]
- [Name] – [Role]
- [Name] – [Role]

## Agenda

1. Review previous action items
2. [Main agenda item]
3. [Secondary agenda item]
4. Next steps and assignments

---

## Discussion

### 1. Previous Action Items

Summary of outstanding items from the last meeting.

| Action | Owner | Due | Status |
|--------|-------|-----|--------|
| [Previous task] | [Name] | [Date] | Complete |
| [Previous task] | [Name] | [Date] | In Progress |

### 2. [Main Agenda Item]

Discussion notes here…

**Decision:** [Decision reached]

### 3. [Secondary Agenda Item]

Discussion notes here…

**Decision:** [Decision reached]

---

## Action Items

| Action | Owner | Due Date | Priority |
|--------|-------|----------|----------|
| [Task description] | [Name] | [Date] | High |
| [Task description] | [Name] | [Date] | Medium |
| [Task description] | [Name] | [Date] | Low |

## Next Meeting

**Date:** [Date]
**Time:** [Time]
**Proposed Agenda:** [Topics]

---

*Minutes recorded by: [Name]*
`,

    // ── Audit Report ─────────────────────────────────────────────
    audit: `# Audit Report

**Client:** [Company Name]
**Audit Period:** [Start Date] – [End Date]
**Auditor:** [Auditor Name / Firm]
**Report Date:** ${today}
**Reference:** AUD-${year}-001

---

## Executive Summary

This report presents findings from the audit conducted for [Company Name] covering [period]. The audit was performed in accordance with [applicable standard or framework].

**Overall Risk Rating:** ● Medium

---

## 1. Scope & Objectives

### 1.1 Scope

The audit covered the following areas:

- Area 1
- Area 2
- Area 3

### 1.2 Objectives

- Verify compliance with [policy / regulation]
- Identify control gaps and vulnerabilities
- Provide actionable remediation recommendations

## 2. Methodology

Describe the audit methodology, tools, sampling procedures, and timeframe.

## 3. Findings

---

### Finding 3.1: [Finding Title]

**Risk Level:** High
**Status:** Open

**Description:**
Detailed description of the finding and how it was identified.

**Impact:**
Potential business or operational impact if left unresolved.

**Recommendation:**
Specific, actionable steps to remediate the finding.

**Management Response:**
Management's planned response and target resolution date.

---

### Finding 3.2: [Finding Title]

**Risk Level:** Medium
**Status:** In Progress

**Description:**
Detailed description of the finding.

**Impact:**
Potential impact on the organization.

**Recommendation:**
Steps to address the finding.

**Management Response:**
Management's planned response and timeline.

---

## 4. Summary of Findings

| # | Finding | Risk Level | Status |
|---|---------|-----------|--------|
| 1 | [Finding 3.1 title] | High | Open |
| 2 | [Finding 3.2 title] | Medium | In Progress |
| 3 | [Finding title] | Low | Closed |

## 5. Conclusion

Summarize the overall audit conclusion, residual risk posture, and required follow-up actions.

---

*This audit was conducted in accordance with applicable professional standards.*
*Confidential — For intended recipients only.*
`,

    // ── Vendor CR (Bank of Jordan) ───────────────────────────────
    'vendor-cr': defaultVendorCrMarkdown(today),
  };
})();

/** Generate the Vendor CR starter frontmatter with today's date. */
function defaultVendorCrMarkdown(today) {
  return `---
template: vendor-cr
projectName: Bank of Jordan — [Project Name]
changeName: [Change Title]
changeNumber: CR-001
requestedBy: [Your Name]
contact: [Email / Phone]
requestDate: ${today}
descriptionOfChange: |
  Describe the requested change, business reason, and expected outcome.
resourceName: [Team / Resource Name]
dateRequested: ${today}
completionDate: [Target Date]
overallManDays: [Number]
breakdownLine1: Analysis — [X] man days
breakdownLine2: Development — [X] man days
breakdownLine3: Testing — [X] man days
breakdownLine4:
breakdownLine5:
breakdownLine6:
breakdownLine7:
impactComments:
decision: 1. Accepted
signoffComments:
tsmeSignature:
tsmeDate:
bojSignature:
bojDate:
---

<!-- Edit the fields above (between --- lines), then Generate Document.
     DOCX export fills the original Vendor CR Word template.
     PDF export uses the preview layout. -->
`;
}
