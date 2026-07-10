import accessibilityGuide from '../guides/accessibility.json'
import colorGuide from '../guides/color.json'
import layoutGuide from '../guides/layout.json'
import spacingGuide from '../guides/spacing.json'
import typographyGuide from '../guides/typography.json'
import type { AiAuditErrorResponse, AiAuditResponse, AuditIssue, AuditResponse, FrameAuditResult, FrameSummary, PluginRequest, Scope, Severity } from './types'

type GuideCondition = {
  type: string
  target: string
  expected?: string | string[]
  value?: string | number
  minWidth?: number
  minHeight?: number
  minOpacity?: number
  maxVisibleEffects?: number
  gridUnit?: number
  properties?: string[]
  allowed?: Array<string | number>
  recommended?: string[]
  tolerance?: number
  palette?: string[]
  maxDistance?: number
  allowImages?: boolean
  minContrast?: number
  largeTextContrast?: number
  largeTextMinSize?: number
  minSize?: number
  nameKeywords?: string[]
}

type GuideRule = {
  ruleId: string
  version: string
  category: string
  component: {
    name: string
    scope: string
  }
  title: string
  description: string
  status: string
  audit_mode: string
  measurability: string
  condition: GuideCondition[]
  logic: 'AND' | 'OR'
  result: {
    pass: string
    fail: string
  }
  source: Record<string, unknown>
  related_rules: string[]
}

const guides = [layoutGuide, spacingGuide, typographyGuide, colorGuide, accessibilityGuide] as GuideRule[]

figma.showUI(__html__, { width: 680, height: 760, themeColors: true })

figma.ui.onmessage = async (message: PluginRequest) => {
  if (message.type === 'run-audit') {
    figma.ui.postMessage(buildAuditResponse(message.scope))
    return
  }

  if (message.type === 'run-ai-audit') {
    await runAiAudit(message.scope, message.serverUrl)
    return
  }

  if (message.type === 'focus-node') {
    await focusNode(message.nodeId)
  }
}

async function focusNode(nodeId: string) {
  const node = await figma.getNodeByIdAsync(nodeId)

  if (!node || node.type === 'DOCUMENT' || node.type === 'PAGE') {
    figma.notify('포커스할 Figma 요소를 찾지 못했습니다.')
    return
  }

  const sceneNode = node as SceneNode
  figma.currentPage.selection = [sceneNode]
  figma.viewport.scrollAndZoomIntoView([sceneNode])
}

function buildAuditResponse(scope: Scope): AuditResponse {
  const frames = getFrames(scope)

  if (frames.length === 0) {
    figma.notify(scope === 'selection' ? '선택된 프레임이 없습니다.' : '현재 페이지에 프레임이 없습니다.')
  }

  const results = frames.map(auditFrame)

  return {
    type: 'audit-result',
    scope,
    guides: getGuideSummaries(),
    frames: results,
    totals: {
      frames: results.length,
      passes: results.reduce((sum, result) => sum + result.passCount, 0),
      warnings: results.reduce((sum, result) => sum + result.warningCount, 0),
      fails: results.reduce((sum, result) => sum + result.failCount, 0)
    }
  }
}

async function runAiAudit(scope: Scope, serverUrl: string) {
  const frames = getFrames(scope)

  if (frames.length === 0) {
    figma.notify(scope === 'selection' ? '선택된 프레임이 없습니다.' : '현재 페이지에 프레임이 없습니다.')
    figma.ui.postMessage({
      type: 'ai-audit-error',
      message: scope === 'selection' ? '선택된 프레임이 없어 AI 검사를 실행하지 않았습니다.' : '현재 페이지에 프레임이 없어 AI 검사를 실행하지 않았습니다.'
    } satisfies AiAuditErrorResponse)
    return
  }

  try {
    const response = await fetch(`${normalizeServerUrl(serverUrl)}/audit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        documentName: figma.root.name,
        pageName: figma.currentPage.name,
        scope,
        guides,
        frames: frames.map(buildFrameContext)
      })
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(errorText || `AI 서버 응답 오류 ${response.status}`)
    }

    const ai = await response.json()
    const result: AiAuditResponse = {
      type: 'ai-audit-result',
      scope,
      guides: getGuideSummaries(),
      ai
    }

    figma.ui.postMessage(result)
  } catch (error) {
    const result: AiAuditErrorResponse = {
      type: 'ai-audit-error',
      message: error instanceof Error ? error.message : 'AI 검사 중 알 수 없는 오류가 발생했습니다.'
    }

    figma.ui.postMessage(result)
  }
}

function normalizeServerUrl(serverUrl: string) {
  return serverUrl.trim().replace(/\/+$/, '')
}

function getGuideSummaries() {
  return guides.map((guide) => ({
    id: guide.ruleId,
    category: guide.category,
    title: guide.title,
    description: guide.description,
    componentName: guide.component.name,
    componentScope: guide.component.scope,
    conditionCount: guide.condition.length,
    raw: guide
  }))
}

function getFrames(scope: Scope): FrameNode[] {
  if (scope === 'selection') {
    return figma.currentPage.selection.filter((node): node is FrameNode => node.type === 'FRAME')
  }

  return figma.currentPage.findAll((node) => node.type === 'FRAME') as FrameNode[]
}

function buildFrameContext(frame: FrameNode) {
  const allNodes = flatten(frame).slice(0, 140)

  return {
    id: frame.id,
    name: frame.name,
    type: frame.type,
    width: round(frame.width),
    height: round(frame.height),
    x: round(frame.x),
    y: round(frame.y),
    layoutMode: frame.layoutMode,
    itemSpacing: frame.layoutMode === 'NONE' ? null : frame.itemSpacing,
    fills: summarizePaints(frame),
    effects: summarizeEffects(frame),
    childrenCount: frame.children.length,
    nodes: allNodes.map((node) => summarizeNodeForAi(node, frame))
  }
}

function summarizeNodeForAi(node: SceneNode, root: FrameNode) {
  const base = {
    id: node.id,
    name: node.name,
    type: node.type,
    depth: nodeDepth(node, root),
    visible: 'visible' in node ? node.visible : true,
    x: 'x' in node ? round(node.x) : null,
    y: 'y' in node ? round(node.y) : null,
    width: 'width' in node ? round(node.width) : null,
    height: 'height' in node ? round(node.height) : null,
    fills: summarizePaints(node),
    effects: 'effects' in node ? summarizeEffects(node) : [],
    cornerRadius: 'cornerRadius' in node && typeof node.cornerRadius === 'number' ? node.cornerRadius : null
  }

  if (node.type === 'TEXT') {
    const fontName = typeof node.fontName === 'symbol' ? null : node.fontName
    return {
      ...base,
      characters: node.characters.slice(0, 300),
      fontSize: typeof node.fontSize === 'number' ? node.fontSize : null,
      fontFamily: fontName && typeof fontName !== 'symbol' ? fontName.family : 'Mixed',
      lineHeight: node.lineHeight === figma.mixed ? 'Mixed' : node.lineHeight
    }
  }

  if ('layoutMode' in node) {
    return {
      ...base,
      layoutMode: node.layoutMode,
      itemSpacing: node.layoutMode === 'NONE' ? null : node.itemSpacing,
      childrenCount: 'children' in node ? node.children.length : 0
    }
  }

  return base
}

function auditFrame(frame: FrameNode): FrameAuditResult {
  const issues: AuditIssue[] = []
  const allNodes = flatten(frame)
  const textNodes = allNodes.filter((node): node is TextNode => node.type === 'TEXT')
  const visibleNodes = allNodes.filter((node) => 'visible' in node && node.visible !== false)

  guides.forEach((guide) => {
    guide.condition.forEach((condition) => auditCondition(guide, condition, frame, allNodes, visibleNodes, textNodes, issues))
  })

  const passCount = issues.filter((issue) => issue.severity === 'pass').length
  const warningCount = issues.filter((issue) => issue.severity === 'warning').length
  const failCount = issues.filter((issue) => issue.severity === 'fail').length
  const score = Math.max(0, Math.round((passCount / Math.max(1, passCount + warningCount * 1.4 + failCount * 2.4)) * 100))

  return {
    frame: summarizeFrame(frame, textNodes),
    score,
    passCount,
    warningCount,
    failCount,
    issues
  }
}

function auditCondition(guide: GuideRule, condition: GuideCondition, frame: FrameNode, allNodes: SceneNode[], visibleNodes: SceneNode[], textNodes: TextNode[], issues: AuditIssue[]) {
  switch (condition.type) {
    case 'frame_min_size':
      auditFrameMinSize(guide, condition, frame, issues)
      break
    case 'auto_layout_required':
      auditAutoLayoutRequired(guide, condition, frame, issues)
      break
    case 'max_layer_depth':
      auditMaxLayerDepth(guide, condition, frame, allNodes, issues)
      break
    case 'allowed_corner_radius':
      auditAllowedCornerRadius(guide, condition, allNodes, issues)
      break
    case 'grid_alignment':
      auditGridAlignment(guide, condition, frame, visibleNodes, issues)
      break
    case 'auto_layout_gap':
      auditAutoLayoutGap(guide, condition, frame, issues)
      break
    case 'text_font_size':
      auditTextFontSize(guide, condition, textNodes, issues)
      break
    case 'text_font_family':
      auditTextFontFamily(guide, condition, textNodes, issues)
      break
    case 'text_line_height_ratio':
      auditTextLineHeightRatio(guide, condition, textNodes, issues)
      break
    case 'fill_palette_distance':
      auditFillPaletteDistance(guide, condition, visibleNodes, issues)
      break
    case 'fill_min_opacity':
      auditFillMinOpacity(guide, condition, visibleNodes, issues)
      break
    case 'background_opacity':
      auditBackgroundOpacity(guide, condition, frame, issues)
      break
    case 'effect_usage':
      auditEffectUsage(guide, condition, frame, issues)
      break
    case 'text_not_empty':
      auditTextNotEmpty(guide, condition, textNodes, issues)
      break
    case 'text_contrast':
      auditTextContrast(guide, condition, frame, textNodes, issues)
      break
    case 'touch_target':
      auditTouchTarget(guide, condition, visibleNodes, issues)
      break
    default:
      add(issues, guide.ruleId, guide.category, 'warning', frame, `지원하지 않는 condition type: ${condition.type}`, condition.target)
  }
}

function auditFrameMinSize(guide: GuideRule, condition: GuideCondition, frame: FrameNode, issues: AuditIssue[]) {
  const minWidth = condition.minWidth ?? 0
  const minHeight = condition.minHeight ?? 0
  const ok = frame.width >= minWidth && frame.height >= minHeight
  add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', frame, ok ? `프레임 크기 ${round(frame.width)}x${round(frame.height)} 기준 충족` : `프레임 크기 ${round(frame.width)}x${round(frame.height)}가 최소 기준보다 작습니다.`, `condition: ${condition.type}, min ${minWidth}x${minHeight}`)
}

function auditAutoLayoutRequired(guide: GuideRule, condition: GuideCondition, frame: FrameNode, issues: AuditIssue[]) {
  const expected = Array.isArray(condition.expected) ? condition.expected : ['HORIZONTAL', 'VERTICAL']
  const hasChildren = frame.children.length > 0
  const ok = !hasChildren || expected.includes(frame.layoutMode)
  add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', frame, ok ? `오토레이아웃 기준 충족: ${frame.layoutMode}` : '자식이 있는 프레임에 오토레이아웃이 없습니다.', `condition: ${condition.type}, expected ${expected.join(', ')}`)
}

function auditMaxLayerDepth(guide: GuideRule, condition: GuideCondition, frame: FrameNode, allNodes: SceneNode[], issues: AuditIssue[]) {
  const maxDepth = Number(condition.value ?? 0)
  const depth = allNodes.reduce((currentDepth, node) => Math.max(currentDepth, nodeDepth(node, frame)), 0)
  add(issues, guide.ruleId, guide.category, depth <= maxDepth ? 'pass' : 'warning', frame, `레이어 깊이 ${depth}`, `condition: ${condition.type}, max ${maxDepth}`)
}

function auditAllowedCornerRadius(guide: GuideRule, condition: GuideCondition, allNodes: SceneNode[], issues: AuditIssue[]) {
  const allowed = (condition.allowed ?? []).map(Number)
  allNodes.forEach((node) => {
    if ('cornerRadius' in node && typeof node.cornerRadius === 'number') {
      const ok = allowed.includes(node.cornerRadius)
      add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `반경 ${node.cornerRadius}px 기준 충족` : `정의되지 않은 반경 ${node.cornerRadius}px`, `condition: ${condition.type}, allowed ${allowed.join(', ')}`)
    }
  })
}

function auditGridAlignment(guide: GuideRule, condition: GuideCondition, frame: FrameNode, visibleNodes: SceneNode[], issues: AuditIssue[]) {
  const grid = condition.gridUnit ?? 4
  const targets = [frame, ...visibleNodes]

  targets.forEach((node) => {
    if (!('x' in node) || !('y' in node) || !('width' in node) || !('height' in node)) return
    const ok = isOnGrid(node.x, grid) && isOnGrid(node.y, grid) && isOnGrid(node.width, grid) && isOnGrid(node.height, grid)
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `${grid}px grid 기준 충족` : `좌표/크기 x:${round(node.x)}, y:${round(node.y)}, ${round(node.width)}x${round(node.height)}가 ${grid}px grid에서 벗어났습니다.`, `condition: ${condition.type}`)
  })
}

function auditAutoLayoutGap(guide: GuideRule, condition: GuideCondition, frame: FrameNode, issues: AuditIssue[]) {
  if (frame.layoutMode === 'NONE') return
  const allowed = (condition.allowed ?? []).map(Number)
  const ok = allowed.includes(frame.itemSpacing)
  add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', frame, ok ? `오토레이아웃 gap ${frame.itemSpacing}px 기준 충족` : `권장 목록에 없는 gap ${frame.itemSpacing}px`, `condition: ${condition.type}, allowed ${allowed.join(', ')}`)
}

function auditTextFontSize(guide: GuideRule, condition: GuideCondition, textNodes: TextNode[], issues: AuditIssue[]) {
  const allowed = (condition.allowed ?? []).map(Number)
  textNodes.forEach((node) => {
    const size = typeof node.fontSize === 'number' ? node.fontSize : 0
    const ok = allowed.includes(size)
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `폰트 크기 ${size}px 기준 충족` : `권장 목록에 없는 폰트 크기 ${size}px`, `condition: ${condition.type}, allowed ${allowed.join(', ')}`)
  })
}

function auditTextFontFamily(guide: GuideRule, condition: GuideCondition, textNodes: TextNode[], issues: AuditIssue[]) {
  const recommended = condition.recommended ?? []
  textNodes.forEach((node) => {
    const fontName = typeof node.fontName === 'symbol' ? null : node.fontName
    const family = fontName && typeof fontName !== 'symbol' ? fontName.family : 'Mixed'
    const ok = recommended.some((font) => family.toLowerCase().includes(font.toLowerCase()))
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `권장 폰트 ${family} 사용` : `권장 목록 밖의 폰트 ${family}`, `condition: ${condition.type}, recommended ${recommended.join(', ')}`)
  })
}

function auditTextLineHeightRatio(guide: GuideRule, condition: GuideCondition, textNodes: TextNode[], issues: AuditIssue[]) {
  const allowed = (condition.allowed ?? []).map(Number)
  const tolerance = condition.tolerance ?? 0.05
  textNodes.forEach((node) => {
    const size = typeof node.fontSize === 'number' ? node.fontSize : 0
    const lineHeight = node.lineHeight
    if (lineHeight === figma.mixed || lineHeight.unit !== 'PIXELS' || size <= 0) return

    const ratio = round(lineHeight.value / size, 1)
    const ok = allowed.some((item) => Math.abs(item - ratio) <= tolerance)
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `행간 비율 ${ratio} 기준 충족` : `권장 목록에 없는 행간 비율 ${ratio}`, `condition: ${condition.type}, allowed ${allowed.join(', ')}`)
  })
}

function auditFillPaletteDistance(guide: GuideRule, condition: GuideCondition, nodes: SceneNode[], issues: AuditIssue[]) {
  const palette = condition.palette ?? []
  const maxDistance = condition.maxDistance ?? 44
  nodes.forEach((node) => {
    getPaints(node).forEach((paint, index) => {
      if (paint.type === 'IMAGE' && condition.allowImages) return
      if (paint.type !== 'SOLID') return
      const hex = rgbToHex(paint.color)
      const distance = nearestPaletteDistance(hex, palette)
      const ok = distance <= maxDistance
      add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `팔레트 근접 색상 ${hex}` : `토큰 팔레트에서 먼 색상 ${hex}`, `condition: ${condition.type}, fill index ${index}, nearest distance ${Math.round(distance)}`)
    })
  })
}

function auditFillMinOpacity(guide: GuideRule, condition: GuideCondition, nodes: SceneNode[], issues: AuditIssue[]) {
  const minOpacity = condition.minOpacity ?? 0.4
  nodes.forEach((node) => {
    getPaints(node).forEach((paint) => {
      if (paint.type !== 'SOLID') return
      const opacity = paint.opacity ?? 1
      const ok = opacity >= minOpacity
      add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', node, ok ? `opacity ${round(opacity, 2)} 기준 충족` : `opacity ${round(opacity, 2)}가 기준보다 낮습니다.`, `condition: ${condition.type}, min ${minOpacity}`)
    })
  })
}

function auditBackgroundOpacity(guide: GuideRule, condition: GuideCondition, frame: FrameNode, issues: AuditIssue[]) {
  const minOpacity = condition.minOpacity ?? 1
  const solidPaints = getPaints(frame).filter((paint): paint is SolidPaint => paint.type === 'SOLID')
  const ok = solidPaints.length > 0 && solidPaints.every((paint) => (paint.opacity ?? 1) >= minOpacity)
  add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', frame, ok ? '프레임 배경 opacity 기준 충족' : '프레임 배경이 없거나 투명도가 적용되어 있습니다.', `condition: ${condition.type}, expected ${condition.expected ?? 'solid'}`)
}

function auditEffectUsage(guide: GuideRule, condition: GuideCondition, frame: FrameNode, issues: AuditIssue[]) {
  const maxVisibleEffects = condition.maxVisibleEffects ?? 1
  const visibleEffects = frame.effects.filter((effect) => effect.visible !== false).length
  const ok = visibleEffects <= maxVisibleEffects
  add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'warning', frame, ok ? `visible effect ${visibleEffects}개 기준 충족` : `visible effect ${visibleEffects}개로 기준보다 많습니다.`, `condition: ${condition.type}, max ${maxVisibleEffects}`)
}

function auditTextNotEmpty(guide: GuideRule, condition: GuideCondition, textNodes: TextNode[], issues: AuditIssue[]) {
  textNodes.forEach((node) => {
    const ok = node.characters.trim().length > 0
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'fail', node, ok ? '텍스트 내용이 비어 있지 않습니다.' : '빈 텍스트 레이어가 있습니다.', `condition: ${condition.type}`)
  })
}

function auditTextContrast(guide: GuideRule, condition: GuideCondition, frame: FrameNode, textNodes: TextNode[], issues: AuditIssue[]) {
  textNodes.forEach((node) => {
    const contrast = estimateTextContrast(node, frame)
    if (!contrast) return

    const isLarge = typeof node.fontSize === 'number' && node.fontSize >= (condition.largeTextMinSize ?? 18)
    const minContrast = isLarge ? condition.largeTextContrast ?? 3 : condition.minContrast ?? 4.5
    const ok = contrast.ratio >= minContrast
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'fail', node, `대비율 ${round(contrast.ratio, 2)}:1`, `condition: ${condition.type}, text ${contrast.text}, background ${contrast.background}, 기준 ${minContrast}:1`)
  })
}

function auditTouchTarget(guide: GuideRule, condition: GuideCondition, nodes: SceneNode[], issues: AuditIssue[]) {
  const minSize = condition.minSize ?? 44
  const keywords = condition.nameKeywords ?? []
  nodes.forEach((node) => {
    const looksInteractive = keywords.some((keyword) => node.name.toLowerCase().includes(keyword))
    if (!looksInteractive || !('width' in node) || !('height' in node)) return

    const ok = node.width >= minSize && node.height >= minSize
    add(issues, guide.ruleId, guide.category, ok ? 'pass' : 'fail', node, ok ? `터치 타깃 ${round(node.width)}x${round(node.height)} 기준 충족` : `터치 타깃 ${round(node.width)}x${round(node.height)}가 ${minSize}px보다 작습니다.`, `condition: ${condition.type}, min ${minSize}`)
  })
}

function summarizeFrame(frame: FrameNode, textNodes: TextNode[]): FrameSummary {
  return {
    id: frame.id,
    name: frame.name,
    width: round(frame.width),
    height: round(frame.height),
    childCount: frame.children.length,
    textCount: textNodes.length,
    layoutMode: frame.layoutMode,
    fills: getSolidFillHexes(frame)
  }
}

function flatten(root: SceneNode): SceneNode[] {
  const nodes: SceneNode[] = [root]
  if ('children' in root) {
    root.children.forEach((child) => {
      nodes.push(...flatten(child))
    })
  }
  return nodes
}

function add(issues: AuditIssue[], ruleId: string, guide: string, severity: Severity, node: SceneNode, message: string, detail?: string) {
  issues.push({
    ruleId,
    guide,
    severity,
    nodeId: node.id,
    nodeName: node.name,
    message,
    detail
  })
}

function nodeDepth(node: SceneNode, root: SceneNode) {
  let depth = 0
  let current: BaseNode | null = node
  while (current && current.id !== root.id) {
    current = current.parent
    depth += 1
  }
  return depth
}

function isOnGrid(value: number, grid: number) {
  return Math.abs(value / grid - Math.round(value / grid)) < 0.02
}

function round(value: number, digits = 0) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function getPaints(node: SceneNode) {
  if (!('fills' in node) || node.fills === figma.mixed) return []
  return node.fills
}

function summarizePaints(node: SceneNode) {
  return getPaints(node).slice(0, 4).map((paint) => {
    if (paint.type === 'SOLID') {
      return {
        type: paint.type,
        color: rgbToHex(paint.color),
        opacity: paint.opacity ?? 1,
        visible: paint.visible !== false
      }
    }

    return {
      type: paint.type,
      opacity: 'opacity' in paint ? paint.opacity ?? 1 : 1,
      visible: paint.visible !== false
    }
  })
}

function summarizeEffects(node: { effects: readonly Effect[] }) {
  return node.effects.slice(0, 4).map((effect) => ({
    type: effect.type,
    visible: effect.visible !== false,
    radius: 'radius' in effect ? effect.radius : null
  }))
}

function getSolidFillHexes(node: SceneNode) {
  return getPaints(node).filter((paint): paint is SolidPaint => paint.type === 'SOLID').map((paint) => rgbToHex(paint.color))
}

function rgbToHex(color: RGB) {
  const toHex = (value: number) => Math.round(value * 255).toString(16).padStart(2, '0').toUpperCase()
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`
}

function nearestPaletteDistance(hex: string, palette: string[]) {
  if (palette.length === 0) return Infinity
  const color = hexToRgb255(hex)
  return Math.min(...palette.map((item) => colorDistance(color, hexToRgb255(item))))
}

function colorDistance(a: Rgb255, b: Rgb255) {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2)
}

function hexToRgb255(hex: string): Rgb255 {
  const clean = hex.replace('#', '')
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  }
}

function estimateTextContrast(text: TextNode, root: FrameNode) {
  const textColor = firstSolidFill(text)
  const backgroundColor = nearestBackgroundFill(text, root)
  if (!textColor || !backgroundColor) return null

  return {
    text: rgbToHex(textColor),
    background: rgbToHex(backgroundColor),
    ratio: contrastRatio(textColor, backgroundColor)
  }
}

function firstSolidFill(node: SceneNode) {
  const paint = getPaints(node).find((fill): fill is SolidPaint => fill.type === 'SOLID')
  return paint?.color ?? null
}

function nearestBackgroundFill(node: SceneNode, root: FrameNode) {
  let current = node.parent
  while (current) {
    if (current.type !== 'PAGE' && current.type !== 'DOCUMENT') {
      const fill = firstSolidFill(current as SceneNode)
      if (fill) return fill
    }
    if (current.id === root.id) break
    current = current.parent
  }
  return { r: 1, g: 1, b: 1 }
}

function contrastRatio(a: RGB, b: RGB) {
  const light = Math.max(relativeLuminance(a), relativeLuminance(b))
  const dark = Math.min(relativeLuminance(a), relativeLuminance(b))
  return (light + 0.05) / (dark + 0.05)
}

function relativeLuminance(color: RGB) {
  const convert = (channel: number) => {
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * convert(color.r) + 0.7152 * convert(color.g) + 0.0722 * convert(color.b)
}

interface Rgb255 {
  r: number
  g: number
  b: number
}
