<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AiAuditErrorResponse, AiAuditResponse, AiAuditResult, AiFrameChecklistItem, AuditIssue, AuditResponse, FrameAuditResult, GuideSummary, Scope } from '../plugin/types'

type RuleFilter = 'all' | 'fail' | 'warning' | 'pass'
type AiFilter = 'all' | 'fail' | 'warning' | 'success'
type View = 'rules' | 'aiCompliance' | 'aiFindings'

const ruleResult = ref<AuditResponse | null>(null)
const aiGuides = ref<GuideSummary[]>([])
const loadingScope = ref<Scope | null>(null)
const aiLoadingScope = ref<Scope | null>(null)
const serverUrl = ref('http://localhost:8787')
const selectedFrameId = ref<string | null>(null)
const activeRuleFilter = ref<RuleFilter>('all')
const activeAiFilter = ref<AiFilter>('all')
const activeView = ref<View>('rules')
const aiResult = ref<AiAuditResult | null>(null)
const aiError = ref('')
const criteriaOpen = ref(false)
const selectedGuideId = ref<string | null>(null)
const guideCopyStatus = ref('')

const isBusy = computed(() => Boolean(loadingScope.value || aiLoadingScope.value))
const busyLabel = computed(() => {
  if (aiLoadingScope.value) return aiLoadingScope.value === 'selection' ? '선택 프레임 AI 판정 중' : '현재 페이지 전체 AI 판정 중'
  if (loadingScope.value) return loadingScope.value === 'selection' ? '선택 프레임 검사 중' : '현재 페이지 전체 검사 중'
  return ''
})

const selectedFrame = computed(() => {
  if (!ruleResult.value) return null
  return ruleResult.value.frames.find((frame) => frame.frame.id === selectedFrameId.value) ?? ruleResult.value.frames[0] ?? null
})

const visibleGuides = computed(() => ruleResult.value?.guides ?? aiGuides.value)
const hasRuleResult = computed(() => Boolean(ruleResult.value))
const hasAiPanel = computed(() => Boolean(aiResult.value || aiLoadingScope.value || aiError.value))
const selectedGuide = computed(() => {
  if (visibleGuides.value.length === 0) return null
  return visibleGuides.value.find((guide) => guide.id === selectedGuideId.value) ?? visibleGuides.value[0]
})
const selectedGuideJson = computed(() => {
  if (!selectedGuide.value) return ''
  return JSON.stringify(selectedGuide.value.raw, null, 2)
})

const filteredIssues = computed(() => {
  if (!selectedFrame.value) return []
  if (activeRuleFilter.value === 'all') return selectedFrame.value.issues
  return selectedFrame.value.issues.filter((issue) => issue.severity === activeRuleFilter.value)
})

const aiBuckets = computed(() => {
  const findings = aiResult.value?.findings ?? []
  return {
    total: findings.length,
    success: findings.filter((finding) => finding.severity === 'positive').length,
    warning: findings.filter((finding) => finding.severity === 'minor').length,
    fail: findings.filter((finding) => finding.severity === 'major' || finding.severity === 'critical').length
  }
})

const filteredFindings = computed(() => {
  const findings = aiResult.value?.findings ?? []
  if (activeAiFilter.value === 'success') return findings.filter((finding) => finding.severity === 'positive')
  if (activeAiFilter.value === 'warning') return findings.filter((finding) => finding.severity === 'minor')
  if (activeAiFilter.value === 'fail') return findings.filter((finding) => finding.severity === 'major' || finding.severity === 'critical')
  return findings
})

const emptyMessage = computed(() => {
  if (!ruleResult.value && !hasAiPanel.value) return '룰 검사 또는 AI 검사를 실행하세요.'
  if (ruleResult.value && ruleResult.value.frames.length === 0) return '검사 대상 프레임이 없습니다.'
  return ''
})

function runAudit(scope: Scope) {
  loadingScope.value = scope
  aiError.value = ''
  activeView.value = 'rules'
  parent.postMessage({ pluginMessage: { type: 'run-audit', scope } }, '*')
}

function runAiAudit(scope: Scope) {
  aiLoadingScope.value = scope
  loadingScope.value = scope
  aiError.value = ''
  aiResult.value = null
  aiGuides.value = []
  activeView.value = 'aiCompliance'
  parent.postMessage({ pluginMessage: { type: 'run-ai-audit', scope, serverUrl: serverUrl.value } }, '*')
}

function selectFrame(frame: FrameAuditResult) {
  selectedFrameId.value = frame.frame.id
  focusNode(frame.frame.id)
}

function focusIssue(issue: AuditIssue) {
  focusNode(issue.nodeId)
}

function focusFinding(finding: { nodeId?: string; frameId: string }) {
  focusNode(finding.nodeId || finding.frameId)
}

function focusChecklistItem(item: AiFrameChecklistItem, frameId: string) {
  focusNode(item.nodeId || frameId)
}

function focusNode(nodeId: string) {
  parent.postMessage({ pluginMessage: { type: 'focus-node', nodeId } }, '*')
}

async function copySelectedGuideJson() {
  if (!selectedGuideJson.value) return
  await navigator.clipboard.writeText(selectedGuideJson.value)
  guideCopyStatus.value = '복사됨'
  window.setTimeout(() => {
    guideCopyStatus.value = ''
  }, 1400)
}

function downloadSelectedGuideJson() {
  if (!selectedGuide.value) return
  const blob = new Blob([selectedGuideJson.value], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${selectedGuide.value.id}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

window.onmessage = (event: MessageEvent) => {
  const message = event.data.pluginMessage as AuditResponse | AiAuditResponse | AiAuditErrorResponse | undefined
  if (!message) return

  if (message.type === 'ai-audit-result') {
    aiResult.value = message.ai
    aiGuides.value = message.guides
    activeView.value = 'aiCompliance'
    aiLoadingScope.value = null
    loadingScope.value = null
    return
  }

  if (message.type === 'ai-audit-error') {
    aiError.value = message.message
    activeView.value = 'aiFindings'
    aiLoadingScope.value = null
    loadingScope.value = null
    return
  }

  if (message.type !== 'audit-result') return

  ruleResult.value = message
  selectedFrameId.value = message.frames[0]?.frame.id ?? null
  if (!aiLoadingScope.value || message.frames.length === 0) {
    aiLoadingScope.value = null
    loadingScope.value = null
  }
}
</script>

<template>
  <main class="shell">
    <header class="topbar">
      <div>
        <p class="eyebrow">GUI Guide QA</p>
        <h1>Pigma</h1>
      </div>
    </header>

    <section v-if="isBusy" class="loading-strip">
      <span>{{ busyLabel }}</span>
      <i />
    </section>

    <section class="control-stack">
      <div class="control-row">
        <div>
          <strong>룰 검사</strong>
          <span>JSON 기준점으로 빠르게 검사</span>
        </div>
        <button :disabled="isBusy" @click="runAudit('selection')">선택</button>
        <button class="primary" :disabled="isBusy" @click="runAudit('page')">페이지 전체</button>
      </div>

      <div class="control-row ai-row">
        <label>
          <span>AI Server</span>
          <input v-model="serverUrl" />
        </label>
        <button :disabled="isBusy" @click="runAiAudit('selection')">선택 AI</button>
        <button class="primary" :disabled="isBusy" @click="runAiAudit('page')">페이지 AI</button>
      </div>
    </section>

    <section v-if="ruleResult && activeView === 'rules'" class="summary">
      <div><strong>{{ ruleResult.totals.frames }}</strong><span>Frames</span></div>
      <div><strong>{{ ruleResult.totals.fails }}</strong><span>Fails</span></div>
      <div><strong>{{ ruleResult.totals.warnings }}</strong><span>Warnings</span></div>
      <div><strong>{{ ruleResult.totals.passes }}</strong><span>Passes</span></div>
    </section>

    <section v-if="aiResult && activeView !== 'rules'" class="summary ai-summary">
      <div><strong>{{ aiResult.frames.length }}</strong><span>AI Frames</span></div>
      <div><strong>{{ aiBuckets.fail }}</strong><span>AI Fails</span></div>
      <div><strong>{{ aiBuckets.warning }}</strong><span>AI Warnings</span></div>
      <div><strong>{{ aiBuckets.success }}</strong><span>AI Success</span></div>
    </section>

    <section v-if="visibleGuides.length" class="criteria">
      <button class="criteria-toggle" @click="criteriaOpen = !criteriaOpen">
        <span><strong>기준점</strong><small>{{ visibleGuides.length }}개 GUI 가이드 룰</small></span>
        <b>{{ criteriaOpen ? '접기' : '보기' }}</b>
      </button>
      <div v-if="criteriaOpen" class="criteria-browser">
        <aside class="criteria-nav">
          <button
            v-for="guide in visibleGuides"
            :key="guide.id"
            :class="{ selected: selectedGuide?.id === guide.id }"
            @click="selectedGuideId = guide.id"
          >
            <span>{{ guide.category }}</span>
            <strong>{{ guide.id }}</strong>
          </button>
        </aside>

        <article v-if="selectedGuide" class="criteria-detail">
          <header>
            <div>
              <span>{{ selectedGuide.category }}</span>
              <h2>{{ selectedGuide.title }}</h2>
              <p>{{ selectedGuide.componentName }} · {{ selectedGuide.componentScope }} · 조건 {{ selectedGuide.conditionCount }}개</p>
            </div>
            <div class="json-actions">
              <button @click="copySelectedGuideJson">{{ guideCopyStatus || 'JSON 복사' }}</button>
              <button class="primary" @click="downloadSelectedGuideJson">다운로드</button>
            </div>
          </header>
          <pre>{{ selectedGuideJson }}</pre>
        </article>
      </div>
    </section>

    <nav v-if="hasRuleResult || hasAiPanel" class="view-tabs">
      <button v-if="hasRuleResult" :class="{ active: activeView === 'rules' }" @click="activeView = 'rules'">룰 검사 결과</button>
      <button v-if="hasAiPanel" :class="{ active: activeView === 'aiCompliance' }" @click="activeView = 'aiCompliance'">AI 리뷰 정합성</button>
      <button v-if="hasAiPanel" :class="{ active: activeView === 'aiFindings' }" @click="activeView = 'aiFindings'">AI 리뷰 결과</button>
    </nav>

    <p v-if="emptyMessage" class="empty">{{ emptyMessage }}</p>

    <section v-if="ruleResult && selectedFrame && activeView === 'rules'" class="content">
      <aside class="frame-list">
        <button v-for="frame in ruleResult.frames" :key="frame.frame.id" :class="{ selected: frame.frame.id === selectedFrame.frame.id }" @click="selectFrame(frame)">
          <span class="frame-title">{{ frame.frame.name }}</span>
          <span class="frame-meta">{{ frame.frame.width }}x{{ frame.frame.height }} · {{ frame.score }}%</span>
        </button>
      </aside>

      <article class="report">
        <header class="frame-head">
          <div>
            <h2>{{ selectedFrame.frame.name }}</h2>
            <p>{{ selectedFrame.frame.childCount }} children · {{ selectedFrame.frame.textCount }} texts · {{ selectedFrame.frame.layoutMode }}</p>
          </div>
          <strong :class="['score', selectedFrame.score < 70 ? 'bad' : selectedFrame.score < 88 ? 'warn' : 'good']">{{ selectedFrame.score }}</strong>
        </header>

        <div class="chips">
          <button :class="{ active: activeRuleFilter === 'all' }" @click="activeRuleFilter = 'all'">전체</button>
          <button :class="{ active: activeRuleFilter === 'fail' }" @click="activeRuleFilter = 'fail'">실패</button>
          <button :class="{ active: activeRuleFilter === 'warning' }" @click="activeRuleFilter = 'warning'">경고</button>
          <button :class="{ active: activeRuleFilter === 'pass' }" @click="activeRuleFilter = 'pass'">성공</button>
        </div>

        <ul class="issue-list">
          <li v-for="issue in filteredIssues" :key="`${issue.ruleId}-${issue.nodeId}-${issue.message}`" :class="issue.severity" @click="focusIssue(issue)">
            <div><span class="badge">{{ issue.severity }}</span><strong>{{ issue.message }}</strong></div>
            <p>{{ issue.nodeName }} · {{ issue.guide }} · {{ issue.ruleId }}</p>
            <small v-if="issue.detail">{{ issue.detail }}</small>
          </li>
        </ul>
      </article>
    </section>

    <section v-if="hasAiPanel && activeView === 'aiCompliance'" class="ai-report">
      <p v-if="aiLoadingScope" class="empty compact">AI가 정합률을 판정하는 중입니다.</p>
      <p v-else-if="aiError" class="error-box">{{ aiError }}</p>
      <p v-else-if="!aiResult" class="empty compact">AI 검사를 실행하면 정합률 요약이 표시됩니다.</p>
      <template v-else>
        <header class="ai-head">
          <div>
            <p class="eyebrow">AI Review Compliance</p>
            <h2>{{ aiResult.summary }}</h2>
          </div>
          <strong :class="['score', aiResult.overallCompliance < 70 ? 'bad' : aiResult.overallCompliance < 88 ? 'warn' : 'good']">{{ aiResult.overallCompliance }}</strong>
        </header>
        <div class="ai-frame-grid">
          <article
            v-for="frame in aiResult.frames"
            :key="frame.frameId"
            :class="['ai-frame', frame.complianceScore < 70 ? 'fail' : frame.complianceScore < 88 ? 'warning' : 'pass']"
          >
            <header @click="focusNode(frame.frameId)"><strong>{{ frame.frameName }}</strong><span>{{ frame.complianceScore }}%</span></header>
            <p>{{ frame.summary }}</p>
            <div class="checklist-groups">
              <section class="check-section pass">
                <h3>PASS 사유</h3>
                <button
                  v-for="item in frame.matchedItems"
                  :key="`${frame.frameId}-matched-${item.ruleId}-${item.nodeId}-${item.title}`"
                  class="checklist-item pass"
                  @click="focusChecklistItem(item, frame.frameId)"
                >
                  <strong>{{ item.title }}</strong>
                  <div class="field-list">
                    <p><b>프레임/노드 이름</b><span>{{ item.nodeName || frame.frameName }}</span></p>
                    <p><b>해당 룰</b><span>{{ item.ruleId }} · {{ item.guide }}</span></p>
                    <p><b>판단 근거</b><span>{{ item.evidence }}</span></p>
                    <p><b>기대 효과</b><span>{{ item.impact }}</span></p>
                  </div>
                </button>
              </section>
              <section class="check-section fail">
                <h3>FAIL 사유</h3>
                <button
                  v-for="item in frame.violatedItems"
                  :key="`${frame.frameId}-violated-${item.ruleId}-${item.nodeId}-${item.title}`"
                  class="checklist-item fail"
                  @click="focusChecklistItem(item, frame.frameId)"
                >
                  <strong>{{ item.title }}</strong>
                  <div class="field-list">
                    <p><b>프레임/노드 이름</b><span>{{ item.nodeName || frame.frameName }}</span></p>
                    <p><b>해당 룰</b><span>{{ item.ruleId }} · {{ item.guide }}</span></p>
                    <p><b>문제점</b><span>{{ item.impact }}</span></p>
                    <p><b>판단 근거</b><span>{{ item.evidence }}</span></p>
                    <p><b>개선방향</b><span>{{ item.recommendation }}</span></p>
                  </div>
                </button>
                <p v-if="frame.violatedItems.length === 0" class="quiet">AI가 명확한 위반 항목을 찾지 못했습니다.</p>
              </section>
            </div>
          </article>
        </div>
      </template>
    </section>

    <section v-if="hasAiPanel && activeView === 'aiFindings'" class="ai-report">
      <p v-if="aiLoadingScope" class="empty compact">AI 리뷰 결과를 불러오는 중입니다.</p>
      <p v-else-if="aiError" class="error-box">{{ aiError }}</p>
      <p v-else-if="!aiResult" class="empty compact">AI 검사를 실행하면 상세 결과가 표시됩니다.</p>
      <template v-else>
        <section class="finding-summary">
          <button :class="{ active: activeAiFilter === 'all' }" @click="activeAiFilter = 'all'">전체 {{ aiBuckets.total }}</button>
          <button :class="{ active: activeAiFilter === 'success' }" @click="activeAiFilter = 'success'">성공 {{ aiBuckets.success }}</button>
          <button :class="{ active: activeAiFilter === 'warning' }" @click="activeAiFilter = 'warning'">경고 {{ aiBuckets.warning }}</button>
          <button :class="{ active: activeAiFilter === 'fail' }" @click="activeAiFilter = 'fail'">실패 {{ aiBuckets.fail }}</button>
        </section>

        <ul class="issue-list ai-findings">
          <li v-for="finding in filteredFindings" :key="`${finding.frameId}-${finding.nodeId}-${finding.title}-${finding.severity}`" :class="finding.severity === 'positive' ? 'pass' : finding.severity === 'minor' ? 'warning' : 'fail'" @click="focusFinding(finding)">
            <div><span class="badge">{{ finding.severity }}</span><strong>{{ finding.title }}</strong></div>
            <div class="field-list finding-fields">
              <p><b>프레임/노드 이름</b><span>{{ finding.frameName }}</span></p>
              <p><b>어느 룰에 해당</b><span>{{ finding.relatedRuleIds.join(', ') || finding.guide }}</span></p>
              <p><b>문제점</b><span>{{ finding.evidence }}</span></p>
              <p><b>개선방향</b><span>{{ finding.recommendation }}</span></p>
            </div>
          </li>
        </ul>
      </template>
    </section>
  </main>
</template>
