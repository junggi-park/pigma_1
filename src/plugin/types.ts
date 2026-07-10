export type Scope = 'selection' | 'page'

export type Severity = 'pass' | 'warning' | 'fail'

export interface AuditIssue {
  ruleId: string
  guide: string
  severity: Severity
  nodeId: string
  nodeName: string
  message: string
  detail?: string
}

export interface FrameSummary {
  id: string
  name: string
  width: number
  height: number
  childCount: number
  textCount: number
  layoutMode: string
  fills: string[]
}

export interface FrameAuditResult {
  frame: FrameSummary
  score: number
  passCount: number
  warningCount: number
  failCount: number
  issues: AuditIssue[]
}

export interface GuideSummary {
  id: string
  category: string
  title: string
  description: string
  componentName: string
  componentScope: string
  conditionCount: number
  raw: unknown
}

export interface AuditResponse {
  type: 'audit-result'
  scope: Scope
  guides: GuideSummary[]
  frames: FrameAuditResult[]
  totals: {
    frames: number
    passes: number
    warnings: number
    fails: number
  }
}

export interface RunAuditRequest {
  type: 'run-audit'
  scope: Scope
}

export interface RunAiAuditRequest {
  type: 'run-ai-audit'
  scope: Scope
  serverUrl: string
}

export interface FocusNodeRequest {
  type: 'focus-node'
  nodeId: string
}

export interface AiFinding {
  frameId: string
  frameName: string
  nodeId?: string
  severity: 'critical' | 'major' | 'minor' | 'positive'
  guide: string
  title: string
  evidence: string
  recommendation: string
  relatedRuleIds: string[]
}

export interface AiFrameChecklistItem {
  nodeId?: string | null
  nodeName?: string | null
  ruleId: string
  guide: string
  title: string
  evidence: string
  impact: string
  recommendation: string
}

export interface AiFrameReview {
  frameId: string
  frameName: string
  complianceScore: number
  summary: string
  keyProblems: string[]
  strengths: string[]
  matchedItems: AiFrameChecklistItem[]
  violatedItems: AiFrameChecklistItem[]
}

export interface AiAuditResult {
  overallCompliance: number
  summary: string
  frames: AiFrameReview[]
  findings: AiFinding[]
}

export interface AiAuditResponse {
  type: 'ai-audit-result'
  scope: Scope
  guides: GuideSummary[]
  ai: AiAuditResult
}

export interface AiAuditErrorResponse {
  type: 'ai-audit-error'
  message: string
}

export type PluginRequest = RunAuditRequest | RunAiAuditRequest | FocusNodeRequest
