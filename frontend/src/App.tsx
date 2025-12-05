import { useCallback, useEffect, useRef, useState } from 'react'
import LogicFlow from '@logicflow/core'
import { DndPanel, SelectionSelect, Menu } from '@logicflow/extension'
import '@logicflow/core/dist/index.css'
import '@logicflow/extension/dist/index.css'
import { Button, message, Space, Input, Modal, Form, InputNumber, Switch } from 'antd'
import { 
  ClearOutlined, 
  DownloadOutlined, 
  CodeOutlined, 
  FileTextOutlined,
  CopyOutlined,
  CheckCircleOutlined,
  DeleteOutlined
} from '@ant-design/icons'
import axios from 'axios'

// 创建带图标的 SVG（缩小尺寸）
const createNodeIcon = (bgColor: string, iconSvg: string) => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <defs>
        <linearGradient id="grad-${bgColor.replace('#', '')}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${bgColor};stop-opacity:1" />
          <stop offset="100%" style="stop-color:${bgColor}dd;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9" fill="url(#grad-${bgColor.replace('#', '')})" />
      <g transform="translate(18, 18)">${iconSvg}</g>
    </svg>
  `
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const paletteIcons = {
  // 框选工具 - 选择框图标
  selection: createNodeIcon(
    '#475569',
    `<rect x="-8" y="-8" width="16" height="16" fill="none" stroke="#fff" stroke-width="2" rx="1.5"/>
     <circle cx="-5" cy="-5" r="1.5" fill="#fff"/>`
  ),
  // 状态节点 - 圆角矩形，代表状态
  state: createNodeIcon(
    '#6366f1',
    `<rect x="-7" y="-5" width="14" height="10" rx="2" fill="#fff" stroke="#fff" stroke-width="0.5"/>
     <circle cx="-4" cy="0" r="1.5" fill="#6366f1"/>
     <circle cx="0" cy="0" r="1.5" fill="#6366f1"/>
     <circle cx="4" cy="0" r="1.5" fill="#6366f1"/>`
  ),
  // 条件分支 - 菱形
  condition: createNodeIcon(
    '#fb923c',
    `<path d="M 0 -8 L 8 0 L 0 8 L -8 0 Z" fill="#fff" stroke="#fff" stroke-width="0.5"/>
     <line x1="0" y1="-6" x2="0" y2="6" stroke="#fb923c" stroke-width="1.5"/>`
  ),
  // 事件 - 闪电图标
  event: createNodeIcon(
    '#14b8a6',
    `<path d="M -3 -6 L 1.5 -1.5 L -1.5 0 L 3 6 L -1.5 1.5 L 1.5 0 Z" fill="#fff" stroke="#fff" stroke-width="0.5"/>`
  ),
}

const toolbarButtonClass =
  'rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100'
const toolbarDangerButtonClass =
  'rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50'
const primaryButtonClass =
  'rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white shadow hover:bg-indigo-500/90 disabled:cursor-not-allowed disabled:bg-indigo-300'
const panelButtonBase =
  'rounded-lg border px-3 py-1.5 text-xs font-medium tracking-wide transition'
const panelButtonActive = `${panelButtonBase} border-white/40 text-white hover:bg-white hover:text-slate-900`
const panelButtonDisabled = `${panelButtonBase} cursor-not-allowed border-white/20 bg-white/100 text-white/100`

// 使用 Vite 代理路径，避免 CORS 问题
const API_BASE_URL = '/api'

export default function App() {
  const refContainer = useRef<HTMLDivElement | null>(null)
  const lfRef = useRef<LogicFlow | null>(null)
  const [flowchartName, setFlowchartName] = useState('我的流程图')
  const [generatedCode, setGeneratedCode] = useState<string>('')
  const [stateTablePreview, setStateTablePreview] = useState<string>('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [selectedNode, setSelectedNode] = useState<any>(null)
  const autoUpdateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestGenerateFnRef = useRef<(options?: { silent?: boolean }) => Promise<void>>()
  const stateNameCounterRef = useRef(1)

  // 生成状态机代码（FSM 模板）
  const generateStateMachineCode = (
    nodes: any[],
    edges: any[],
    options: { flowName?: string } = {},
  ): { fullCode: string; stateTableCode: string } => {
    const stateNodes = nodes.filter((node: any) => {
      const pattern =
        node.properties?.pattern ||
        (node.type === 'rect' && (node.text?.value?.includes('状态') || node.text?.value === '状态')
          ? 'state'
          : null)
      return pattern === 'state'
    })

    if (stateNodes.length === 0) {
      throw new Error('请至少添加一个状态节点')
    }

    const eventNodes = nodes.filter((node: any) => {
      const pattern =
        node.properties?.pattern ||
        (node.type === 'circle' && (node.text?.value?.includes('事件') || node.text?.value === '事件')
          ? 'event'
          : null)
      return pattern === 'event'
    })

    const slugify = (value: string) =>
      value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'main'

    const toEnumLabel = (value: string, fallback: string) =>
      (value || fallback)
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/__+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toUpperCase() || fallback

    const pickStringValue = (candidates: Array<string | undefined>, fallback: string) => {
      for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim().length > 0) {
          return candidate.trim()
        }
      }
      return fallback
    }

    const pickNumberValue = (candidates: Array<number | undefined>, fallback: number) => {
      for (const candidate of candidates) {
        if (typeof candidate === 'number' && !Number.isNaN(candidate)) {
          return candidate
        }
      }
      return fallback
    }

    const pickBoolValue = (candidates: Array<boolean | undefined>, fallback: boolean) => {
      for (const candidate of candidates) {
        if (typeof candidate === 'boolean') {
          return candidate
        }
      }
      return fallback
    }

    const flowNameValue = options.flowName?.trim() || flowchartName || 'FSM Main'
    const baseSlug = slugify(flowNameValue)
    const prefixedSlug = baseSlug.startsWith('fsm_') ? baseSlug : `fsm_${baseSlug}`
    const slugCore = prefixedSlug.replace(/^fsm_/, '')
    const macroPrefix = `F_${slugCore.toUpperCase()}`
    const fsmPrefix = prefixedSlug
    const tagName = slugCore.toUpperCase()

    const stateMeta = stateNodes.map((stateNode: any, index: number) => {
      const displayName =
        stateNode.properties?.stateName?.trim() ||
        (typeof stateNode.text === 'string'
          ? stateNode.text.trim()
          : stateNode.text?.value?.trim()) ||
        `STATE_${index + 1}`
      const enumName = `${macroPrefix}_S_${toEnumLabel(displayName, `STATE_${index + 1}`)}`
      return {
        id: stateNode.id,
        displayName,
        enumName,
        properties: stateNode.properties || {},
      }
    })
    const stateMetaMap = new Map(stateMeta.map((meta) => [meta.id, meta]))

    const stateToEventMap = new Map<string, { eventId: string | null; nextStateId: string }[]>()
    stateNodes.forEach((stateNode: any) => {
      const transitions: { eventId: string | null; nextStateId: string }[] = []
      edges.forEach((edge: any) => {
        if (edge.sourceNodeId === stateNode.id) {
          const targetNode = nodes.find((n: any) => n.id === edge.targetNodeId)
          if (!targetNode) return
          const targetPattern =
            targetNode.properties?.pattern ||
            (targetNode.type === 'circle' && targetNode.text?.value?.includes('事件') ? 'event' : null)

          if (targetPattern === 'event') {
            edges.forEach((eventEdge: any) => {
              if (eventEdge.sourceNodeId === targetNode.id) {
                const nextStateNode = nodes.find((n: any) => n.id === eventEdge.targetNodeId)
                if (!nextStateNode) return
                const nextPattern =
                  nextStateNode.properties?.pattern ||
                  (nextStateNode.type === 'rect' && nextStateNode.text?.value?.includes('状态') ? 'state' : null)
                if (nextPattern === 'state') {
                  transitions.push({ eventId: targetNode.id, nextStateId: nextStateNode.id })
                }
              }
            })
          } else if (targetPattern === 'state') {
            transitions.push({ eventId: null, nextStateId: targetNode.id })
          }
        }
      })
      if (transitions.length > 0) {
        stateToEventMap.set(stateNode.id, transitions)
      }
    })

    const usedEventValues = new Set<number>([0])
    const findNextEventValue = () => {
      let candidate = 1
      while (usedEventValues.has(candidate)) {
        candidate += 1
      }
      usedEventValues.add(candidate)
      return candidate
    }

    const defaultEventMeta = {
      id: '__none__',
      displayName: 'NONE',
      enumName: `${macroPrefix}_E_NONE`,
      value: 0,
    }

    const eventMeta = eventNodes.map((eventNode: any, index: number) => {
      const displayName =
        eventNode.properties?.eventName?.trim() ||
        (typeof eventNode.text === 'string'
          ? eventNode.text.trim()
          : eventNode.text?.value?.trim()) ||
        `EVENT_${index + 1}`
      const enumName = `${macroPrefix}_E_${toEnumLabel(displayName, `EVENT_${index + 1}`)}`
      let value =
        typeof eventNode.properties?.eventValue === 'number'
          ? eventNode.properties.eventValue
          : undefined
      if (value === undefined || usedEventValues.has(value)) {
        value = findNextEventValue()
      } else {
        usedEventValues.add(value)
      }
      return {
        id: eventNode.id,
        displayName,
        enumName,
        value,
        properties: eventNode.properties || {},
      }
    })
    const eventMetaMap = new Map(eventMeta.map((meta) => [meta.id, meta]))

    let stateTableCode = 'static struct StateTable fsm_user_table[] = {\n'
    stateTableCode +=
      '    //区分事件组变量       编号         到来的事件               当前的状态             下一个状态                超时  立即执行  将要执行的函数\n'

    stateMeta.forEach((state) => {
      const transitions = stateToEventMap.get(state.id) || []
      const rows = transitions.length > 0 ? transitions : [{ eventId: null, nextStateId: state.id }]
      rows.forEach((transition) => {
        const eventInfo = transition.eventId ? eventMetaMap.get(transition.eventId) : undefined
        const eventMetaData = eventInfo || defaultEventMeta
        const nextStateMeta = stateMetaMap.get(transition.nextStateId) || state
        const stateProps = state.properties || {}
        const eventProps = eventInfo?.properties || {}

        const dirPointer = pickStringValue(
          [eventProps.dirPointer, stateProps.dirPointer],
          'nullptr',
        )
        const dirValue = pickNumberValue(
          [eventProps.dirValue, stateProps.dirValue],
          0,
        )
        const timeoutSeconds = pickNumberValue(
          [eventProps.timeoutS, stateProps.timeoutS],
          0,
        )
        const justDoIt = pickBoolValue(
          [eventProps.justDoIt, stateProps.justDoIt],
          false,
        )
        const actFun = pickStringValue(
          [eventProps.actFun, stateProps.actFun],
          'nullptr',
        )

        stateTableCode += `    // 状态: ${state.displayName} -> 事件: ${eventMetaData.displayName} -> 状态: ${nextStateMeta.displayName}\n`
        stateTableCode += `    { ${dirPointer} , ${dirValue} , ${eventMetaData.enumName} , ${state.enumName} , ${nextStateMeta.enumName} , ${timeoutSeconds} , ${justDoIt ? 'true' : 'false'} , ${actFun} },\n`
      })
    })

    stateTableCode += '};\n'

    const initialStateMeta =
      stateMeta.find((meta) => meta.properties?.initialState) || stateMeta[0]

    const stateEnumStr = `enum ${fsmPrefix}_state_enum {\n${stateMeta
      .map((meta) => `    ${meta.enumName},         // ${meta.displayName}`)
      .join('\n')}\n};\n`

    const eventEnumStr = `enum ${fsmPrefix}_event_enum {\n${[
      defaultEventMeta,
      ...eventMeta,
    ]
      .map((meta) => `    ${meta.enumName} = ${meta.value},         // ${meta.displayName}`)
      .join('\n')}\n};\n`

    const stateToStr = `static const char* ${fsmPrefix}_state_to_str(uint8_t state) {\n    switch (state) {\n${stateMeta
      .map((meta) => `        case ${meta.enumName}: return "${meta.displayName}";`)
      .join('\n')}\n        default:\n            return "UNKNOWN";\n    }\n}\n`

    const eventToStr = `static const char* ${fsmPrefix}_event_to_str(uint8_t event) {\n    switch (event) {\n${[
      defaultEventMeta,
      ...eventMeta,
    ]
      .map((meta) => `        case ${meta.enumName}: return "${meta.displayName}";`)
      .join('\n')}\n        default:\n            return "UNKNOWN";\n    }\n}\n`

    const includesBlock = `#include "freertos/idf_additions.h"\n#include "fsm_lib.h"\n#include "${fsmPrefix}.h"\n#include "esp_log.h"\n`

    const timeoutHelpers = `static uint32_t timeout_ms_tick = 0;\n\nstatic void ${fsmPrefix}_set_timeout_s(uint16_t sec) {\n    if (sec) {\n        if (sec != 0xffff) {\n            timeout_ms_tick = esp_log_timestamp() + sec * 1000;\n            ESP_LOGI(TAG, "timeout reset %ds", sec);\n        }\n    } else {\n        timeout_ms_tick = 0;\n    }\n}\n\nstatic void ${fsmPrefix}_timeout_task(void* arg) {\n    fsm_handle_t fsm_handle = (fsm_handle_t)arg;\n    if (fsm_handle == nullptr) {\n        ESP_LOGE(TAG, "${fsmPrefix}_timeout_task handle is nullptr");\n        vTaskDelete(nullptr);\n    }\n    ESP_LOGI(TAG, "${fsmPrefix}_timeout_task started");\n    while (true) {\n        vTaskDelay(pdMS_TO_TICKS(100));\n        if (timeout_ms_tick != 0 && timeout_ms_tick < esp_log_timestamp()) {\n            timeout_ms_tick = 0;\n            fsm_timeout_trig(fsm_handle);\n        }\n    }\n}\n`

    const handleName = `s_${fsmPrefix}_handle`

    const initFunction = `static fsm_handle_t ${handleName} = nullptr;\n\nint ${fsmPrefix}_init(void) {\n    if (${handleName} != nullptr) {\n        return 0;\n    }\n    ${handleName} = fsm_init(\n        fsm_user_table,\n        ${initialStateMeta.enumName},\n        sizeof(fsm_user_table),\n        ${fsmPrefix}_set_timeout_s);\n    if (${handleName} == nullptr) {\n        ESP_LOGE(TAG, "${fsmPrefix}_init error");\n        return -1;\n    }\n    xTaskCreate(${fsmPrefix}_timeout_task, "${fsmPrefix}_timeout_task", 1024 * 4, ${handleName}, 5, nullptr);\n    return 0;\n}\n`

    const eventTrigFunction = `void ${fsmPrefix}_event_trig(enum ${fsmPrefix}_event_enum event, void *arg) {\n    const char* last_state = ${fsmPrefix}_get_current_state_str();\n    int err = fsm_event_handle(${handleName}, event, arg);\n    switch (err) {\n    case 0:\n        ESP_LOGI(TAG, "%s,%s -> %s", ${fsmPrefix}_event_to_str(event), last_state, ${fsmPrefix}_get_current_state_str());\n        break;\n    case -1:\n        ESP_LOGW(TAG, "fsm event no branch: %s", ${fsmPrefix}_event_to_str(event));\n        break;\n    case -2:\n        ESP_LOGW(TAG, "fsm event semaphore trig");\n        break;\n    default:\n        ESP_LOGE(TAG, "fsm event unknown err %d", err);\n        break;\n    }\n}\n\nuint8_t ${fsmPrefix}_get_current_state(void) {\n    return fsm_get_current_state(${handleName});\n}\n\nconst char* ${fsmPrefix}_get_current_state_str(void) {\n    return ${fsmPrefix}_state_to_str(fsm_get_current_state(${handleName}));\n}\n`

    const fullCode = [
      includesBlock,
      `static const char *TAG = "${tagName}";\n`,
      stateEnumStr,
      stateToStr,
      eventEnumStr,
      eventToStr,
      stateTableCode,
      timeoutHelpers,
      initFunction,
      eventTrigFunction,
    ].join('\n')

    return {
      fullCode,
      stateTableCode,
    }
  }

  const generateCode = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!lfRef.current) {
        if (!silent) {
          message.warning('LogicFlow 未初始化')
        }
        setGeneratedCode('')
        return
      }

      const data = lfRef.current.getGraphData() as any
      const nodes = data.nodes || []
      const edges = data.edges || []

      if (nodes.length === 0) {
        if (!silent) {
          message.warning('请先添加节点到画布')
        }
        setGeneratedCode('')
        return
      }

      // 检查是否有状态节点
      const hasStateNodes = nodes.some((node: any) => {
        const pattern = node.properties?.pattern || 
          (node.type === 'rect' && (node.text?.value?.includes('状态') || node.text?.value === '状态') ? 'state' : null)
        return pattern === 'state'
      })

      // 如果有状态节点，在前端生成状态机代码
      if (hasStateNodes) {
        setIsGenerating(true)
        try {
        const { fullCode, stateTableCode } = generateStateMachineCode(nodes, edges, {
          flowName: flowchartName,
        })
        setGeneratedCode(fullCode)
        setStateTablePreview(stateTableCode)
          if (!silent) {
            message.success(`状态机代码生成成功！包含 ${nodes.filter((n: any) => n.properties?.pattern === 'state' || (n.type === 'rect' && n.text?.value?.includes('状态'))).length} 个状态节点`)
          }
        } catch (error: any) {
          console.error('生成状态机代码失败:', error)
          if (!silent) {
            message.error(`生成失败: ${error.message}`)
          }
        } finally {
          setIsGenerating(false)
        }
        return
      }

      // 没有状态节点时，清空状态表预览并走后端生成
      setStateTablePreview('')
      setIsGenerating(true)

      // 健康检查（通过 Vite 代理）
      try {
        await axios.get(`${API_BASE_URL}/health`, { timeout: 2000 })
      } catch (healthError: any) {
        if (!silent) {
          message.error({
            content: '无法连接到后端服务，请确保服务已在 8257 端口运行',
            duration: 5,
          })
        }
        console.error('健康检查失败:', healthError)
        setIsGenerating(false)
        return
      }

      try {
        // 构建 LogicFlow 导出数据
        const exportData = {
          name: flowchartName || '未命名流程图',
          description: '从 LogicFlow 编辑器导出',
          nodes: nodes.map((node: any) => {
            let pattern = node.properties?.pattern
            if (!pattern) {
              if (node.type === 'circle') {
                const textValue = node.text?.value || node.text || ''
                pattern = textValue.includes('事件') || textValue === '事件' ? 'event' : 'event'
              } else if (node.type === 'diamond') {
                pattern = 'condition'
              } else if (node.type === 'rect') {
                const textValue = node.text?.value || node.text || ''
                if (textValue.includes('状态') || textValue === '状态') {
                  pattern = 'state'
                } else {
                  pattern = 'state' // 默认矩形为状态节点
                }
              } else {
                pattern = 'state'
              }
            }

            let logicalType = pattern

            return {
              id: node.id,
              type: logicalType,
              x: node.x,
              y: node.y,
              properties: {
                ...(node.properties || {}),
                pattern,
              },
              text: node.text
                ? {
                    value: typeof node.text === 'string' ? node.text : node.text.value || '',
                    x: node.x,
                    y: node.y,
                  }
                : undefined,
            }
          }),
          edges: edges.map((edge: any) => ({
            id: edge.id,
            type: edge.type || 'polyline',
            sourceNodeId: edge.sourceNodeId,
            targetNodeId: edge.targetNodeId,
            properties: edge.properties || {},
            text: edge.text
              ? {
                  value: typeof edge.text === 'string' ? edge.text : edge.text.value || '',
                }
              : undefined,
          })),
        }

        const response = await axios.post(`${API_BASE_URL}/generate`, exportData, {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        })

        if (response.data && response.data.code) {
          setGeneratedCode(response.data.code)
          if (!silent) {
            message.success(`代码生成成功！包含 ${response.data.node_count || 0} 个节点`)
          }
        } else {
          console.error('服务器返回数据格式错误:', response.data)
          if (!silent) {
            message.error('服务器返回数据格式错误')
          }
        }
      } catch (error: any) {
        console.error('生成代码失败 - 完整错误信息:', error)
        console.error('错误响应数据:', error.response?.data)
        console.error('错误状态码:', error.response?.status)

        if (!silent) {
          if (error.response) {
            const errorMessage =
              error.response.data?.error ||
              error.response.data?.message ||
              error.response.statusText
            const statusCode = error.response.status
            message.error({
              content: `生成失败 (${statusCode}): ${errorMessage}`,
              duration: 5,
            })
          } else if (error.request) {
            message.error({
              content: '无法连接到服务器，请确保后端服务已启动',
              duration: 5,
            })
          } else {
            message.error({
              content: `生成失败: ${error.message}`,
              duration: 5,
            })
          }
        }
      } finally {
        setIsGenerating(false)
      }
    },
    [flowchartName],
  )

  useEffect(() => {
    latestGenerateFnRef.current = generateCode
  }, [generateCode])

  useEffect(() => {
    return () => {
      if (autoUpdateTimerRef.current) {
        clearTimeout(autoUpdateTimerRef.current)
      }
    }
  }, [])

  const PatternItems = [
    {
      label: '框选工具',
      icon: paletteIcons.selection,
      image: paletteIcons.selection,
      callback: () => {
        const lf: any = lfRef.current
        if (lf && typeof lf.openSelectionSelect === 'function') {
          lf.openSelectionSelect()
          if (typeof lf.once === 'function' && typeof lf.closeSelectionSelect === 'function') {
            lf.once('selection:selected', () => {
              lf.closeSelectionSelect()
            })
          }
        } else {
          message.info('当前版本暂未启用独立框选按钮，可直接按住 Shift 点击进行多选')
        }
      },
    },
    {
      type: 'rect',
      text: '状态',
      label: '状态节点',
      icon: paletteIcons.state,
      image: paletteIcons.state,
      properties: {
        pattern: 'state',
        stateId: '',
        stateName: '',
        initialState: false,
        dirPointer: '',
        dirValue: 0,
        event: 0,
        curState: 0,
        nextState: 0,
        timeoutS: 0,
        justDoIt: false,
        actFun: '',
      },
    },
    {
      type: 'diamond',
      text: '条件',
      label: '条件分支',
      icon: paletteIcons.condition,
      image: paletteIcons.condition,
      properties: {
        pattern: 'condition',
        trueLabel: 'Yes',
        falseLabel: 'No',
      },
    },
    {
      type: 'circle',
      text: '事件',
      label: '事件',
      icon: paletteIcons.event,
      image: paletteIcons.event,
      properties: {
        pattern: 'event',
        eventName: 'EVENT_1',
        eventValue: 1,
      },
    },
  ]

  useEffect(() => {
    if (!refContainer.current) return

    const lf = new LogicFlow({
      container: refContainer.current,
      grid: {
        size: 10,
        visible: true,
      },
      background: {
        backgroundColor: '#f7f9ff',
      },
      keyboard: {
        enabled: true,
      },
      plugins: [DndPanel, SelectionSelect, Menu],
    })

    lf.setPatternItems(PatternItems)
    lf.setDefaultEdgeType('polyline')

    // 设置主题
    lf.setTheme({
      baseNode: {
        fill: '#FFFFFF',
        stroke: '#000000',
        strokeWidth: 2,
      },
      baseEdge: {
        stroke: '#000000',
        strokeWidth: 2,
      },
      nodeText: {
        fontSize: 14,
        color: '#000000',
        overflowMode: 'autoWrap',
        lineHeight: 1.5,
        textAnchor: 'middle',
        dominantBaseline: 'middle',
      },
    })

    lf.render({})
    lfRef.current = lf

    // 配置右键菜单
    ;(lf as any).setMenuConfig({
      nodeMenu: [
        {
          text: '删除',
          callback: (node: any) => {
            lf.deleteNode(node.id)
            message.success('节点已删除')
          },
        },
      ],
      edgeMenu: [
        {
          text: '删除',
          callback: (edge: any) => {
            lf.deleteEdge(edge.id)
            message.success('连线已删除')
          },
        },
      ],
    })

    // 在渲染后手动设置图标
    const applyIcons = () => {
      const dndItems = document.querySelectorAll('.lf-dnd-item')
      dndItems.forEach((item, index) => {
        const shapeEl = item.querySelector('.lf-dnd-shape') as HTMLElement
        const labelEl = item.querySelector('.lf-dnd-label') as HTMLElement
        if (shapeEl) {
          // 优先使用索引匹配，如果失败则使用标签文本匹配
          const patternItem = PatternItems[index] || PatternItems.find((p) => p.label === labelEl?.textContent?.trim())
          const iconUrl = patternItem?.image || patternItem?.icon
          if (iconUrl) {
            shapeEl.style.backgroundImage = `url("${iconUrl}")`
            shapeEl.style.backgroundSize = 'contain'
            shapeEl.style.backgroundRepeat = 'no-repeat'
            shapeEl.style.backgroundPosition = 'center'
            // 确保图标可见
            shapeEl.style.display = 'flex'
          }
        }
      })
    }

    // 使用 MutationObserver 监听 DOM 变化
    const observer = new MutationObserver(() => {
      applyIcons()
    })

    if (refContainer.current) {
      observer.observe(refContainer.current, {
        childList: true,
        subtree: true,
      })
    }

    // 立即尝试应用一次
    setTimeout(applyIcons, 200)
    setTimeout(applyIcons, 500)

    const handleAutoStateName = (event: any) => {
      const nodeData = event?.data
      if (!nodeData || !lfRef.current) return
      const pattern =
        nodeData.properties?.pattern ||
        (nodeData.type === 'rect' &&
        ((typeof nodeData.text === 'string' && nodeData.text.includes('状态')) ||
          nodeData.text?.value?.includes('状态'))
          ? 'state'
          : null)
      if (pattern !== 'state') {
        return
      }

      const existingNameRaw =
        nodeData.properties?.stateName ??
        (typeof nodeData.text === 'string'
          ? nodeData.text
          : nodeData.text?.value)
      const existingName = existingNameRaw?.trim() || ''
      const isDefaultName =
        !existingName ||
        existingName === '状态' ||
        /^状态\d+$/i.test(existingName)

      if (existingName && !isDefaultName) {
        syncStateNameCounter()
        return
      }

      const newName = getNextStateName()
      const graphData = lfRef.current.getGraphData() as any
      const targetNode = graphData.nodes?.find((n: any) => n.id === nodeData.id)
      if (targetNode) {
        targetNode.properties = {
          ...(targetNode.properties || {}),
          stateName: newName,
        }
        targetNode.text = { value: newName, x: targetNode.x, y: targetNode.y }
      }

      const nodeModel = lfRef.current.getNodeModelById(nodeData.id)
      if (nodeModel) {
        if (!nodeModel.properties) {
          nodeModel.properties = {}
        }
        nodeModel.properties.stateName = newName
        if (typeof nodeModel.updateText === 'function') {
          nodeModel.updateText(newName)
        } else {
          nodeModel.text = { value: newName, x: nodeData.x, y: nodeData.y }
        }
        if (typeof (nodeModel as any).updateAttributes === 'function') {
          ;(nodeModel as any).updateAttributes()
        }
      }
    }

    ;(lf as any).on('node:added', handleAutoStateName)
    syncStateNameCounter()

    const autoUpdateEvents = [
      'node:added',
      'node:deleted',
      'node:move',
      'node:moving',
      'edge:added',
      'edge:deleted',
      'edge:change',
      'history:change',
    ]

    const handleAutoEvent = () => {
      if (autoUpdateTimerRef.current) {
        clearTimeout(autoUpdateTimerRef.current)
      }
      autoUpdateTimerRef.current = setTimeout(() => {
        latestGenerateFnRef.current?.({ silent: true })
      }, 1000)
    }

    autoUpdateEvents.forEach((event) => {
      ;(lf as any).on(event, handleAutoEvent)
    })

    // 监听节点选择事件
    ;(lf as any).on('node:click', (data: any) => {
      const nodeData = data.data
      setSelectedNode(nodeData)
    })

    ;(lf as any).on('blank:click', () => {
      setSelectedNode(null)
    })

    // 窗口大小改变时调整画布
    const handleResize = () => {
      if (refContainer.current && lfRef.current) {
        const width = refContainer.current.offsetWidth || 800
        const height = refContainer.current.offsetHeight || 600
        if (typeof (lfRef.current as any).resize === 'function') {
          (lfRef.current as any).resize(width, height)
        }
      }
    }

    window.addEventListener('resize', handleResize)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', handleResize)
      if (autoUpdateTimerRef.current) {
        clearTimeout(autoUpdateTimerRef.current)
      }
      if (typeof (lf as any).off === 'function') {
        ;(lf as any).off('node:added', handleAutoStateName)
      }
      autoUpdateEvents.forEach((event) => {
        if (typeof (lf as any).off === 'function') {
          ;(lf as any).off(event, handleAutoEvent)
        }
      })
      if (lfRef.current) {
        try {
          if (typeof (lfRef.current as any).destroy === 'function') {
            (lfRef.current as any).destroy()
          } else if (typeof (lfRef.current as any).unmount === 'function') {
            (lfRef.current as any).unmount()
          } else {
            if (refContainer.current) {
              refContainer.current.innerHTML = ''
            }
          }
        } catch (e) {
          console.warn('Error cleaning up LogicFlow:', e)
          if (refContainer.current) {
            refContainer.current.innerHTML = ''
          }
        }
        lfRef.current = null
      }
    }
  }, [])

  const handleClear = () => {
    if (!lfRef.current) return
    Modal.confirm({
      title: '确认清空',
      content: '确定要清空画布吗？此操作不可恢复。',
      okText: '确定',
      cancelText: '取消',
      onOk: () => {
        lfRef.current?.clearData()
        message.success('画布已清空')
        setGeneratedCode('')
      },
    })
  }

  const handleDownload = () => {
    if (!lfRef.current) return
    const data = lfRef.current.getGraphData() as any
    const jsonStr = JSON.stringify(data, null, 2)
    const blob = new Blob([jsonStr], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${flowchartName || 'flowchart'}.json`
    a.click()
    URL.revokeObjectURL(url)
    message.success('JSON 文件已下载')
  }

  const handleDeleteSelected = () => {
    if (!lfRef.current) return
    
    if (selectedNode) {
      // 删除选中的节点
      lfRef.current.deleteNode(selectedNode.id)
      setSelectedNode(null)
      message.success('节点已删除')
    } else {
      // 如果没有选中节点，尝试删除所有选中的元素
      const selectedElements = (lfRef.current as any).getSelectElements()
      if (selectedElements && selectedElements.length > 0) {
        selectedElements.forEach((element: any) => {
          if (element.type === 'node') {
            lfRef.current?.deleteNode(element.id)
          } else if (element.type === 'edge') {
            lfRef.current?.deleteEdge(element.id)
          }
        })
        message.success(`已删除 ${selectedElements.length} 个元素`)
      } else {
        message.warning('请先选中要删除的节点或连线')
      }
    }
  }

  const handleCopyCode = async () => {
    if (!generatedCode) {
      message.warning('暂无可复制的代码')
      return
    }
    try {
      await navigator.clipboard.writeText(generatedCode)
      setCopied(true)
      message.success('代码已复制到剪贴板')
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      message.error('复制失败，请手动复制')
    }
  }

  const handleManualGenerate = () => {
    generateCode()
  }

  const handleDownloadCode = () => {
    if (!generatedCode) {
      message.warning('暂无可下载的代码')
      return
    }
    const blob = new Blob([generatedCode], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${flowchartName || 'generated'}.c`
    a.click()
    URL.revokeObjectURL(url)
    message.success('C 代码文件已下载')
  }

  const handlePropertyChange = (field: string, value: any) => {
    if (!selectedNode || !lfRef.current) return

    // 获取当前节点数据
    const graphData = lfRef.current.getGraphData() as any
    const nodeData = graphData.nodes.find((n: any) => n.id === selectedNode.id)
    
    if (nodeData) {
      const currentProperties = nodeData.properties || {}
      const newProperties = {
        ...currentProperties,
        [field]: value,
      }
      
      // 更新节点数据
      nodeData.properties = newProperties
      
      // 如果是状态名称，也更新节点文本
      if (field === 'stateName') {
        const textValue = typeof value === 'string' ? { value, x: nodeData.x, y: nodeData.y } : value
        nodeData.text = textValue
      }

      // 使用 setProperties 方法（如果存在）
      const nodeModel = lfRef.current.getNodeModelById(selectedNode.id)
      if (nodeModel) {
        // 直接修改 nodeModel 的 properties
        if (!nodeModel.properties) {
          nodeModel.properties = {}
        }
        Object.assign(nodeModel.properties, newProperties)
        
        // 更新文本
        if (field === 'stateName') {
          if (typeof nodeModel.updateText === 'function') {
            nodeModel.updateText(value)
          } else {
            nodeModel.text = typeof value === 'string' ? { value, x: nodeData.x, y: nodeData.y } : nodeData.text
          }
        }
        
        // 触发节点更新，确保视图刷新
        if (typeof (nodeModel as any).updateAttributes === 'function') {
          (nodeModel as any).updateAttributes()
        }
      }

      // 立即更新 selectedNode 状态，确保表单能响应
      setSelectedNode((prev: any) => {
        if (!prev || prev.id !== selectedNode.id) return prev
        return {
          ...prev,
          properties: newProperties,
          text: field === 'stateName' ? (typeof value === 'string' ? { value, x: prev.x, y: prev.y } : prev.text) : prev.text,
        }
      })

      if (field === 'stateName') {
        syncStateNameCounter()
      }

      // 触发自动更新
      latestGenerateFnRef.current?.({ silent: true })
    }
  }

  const handleConditionEdgeChange = (edgeId: string, value: string) => {
    if (!lfRef.current) return
    const graphData = lfRef.current.getGraphData() as any
    const edges = graphData.edges || []
    const edgeData = edges.find((edge: any) => edge.id === edgeId)
    if (!edgeData) return

    const newProperties = {
      ...(edgeData.properties || {}),
      condition: value,
    }
    edgeData.properties = newProperties

    const edgeModel = (lfRef.current as any).getEdgeModelById?.(edgeId)
    if (edgeModel) {
      if (!edgeModel.properties) {
        edgeModel.properties = {}
      }
      edgeModel.properties.condition = value
      if (typeof edgeModel.updateText === 'function') {
        edgeModel.updateText(value || '')
      } else if (typeof edgeModel.setText === 'function') {
        edgeModel.setText(value || '')
      } else {
        edgeModel.text = { value: value || '', x: 0, y: 0 }
      }
    }

    // 只触发后端计算，不重新挂载表单，避免输入框失去焦点
    latestGenerateFnRef.current?.({ silent: true })
  }

  const getConditionEdges = () => {
    if (!lfRef.current || !selectedNode) return []
    const graphData = lfRef.current.getGraphData() as any
    const nodes = graphData.nodes || []
    return (graphData.edges || [])
      .filter((edge: any) => edge.sourceNodeId === selectedNode.id)
      .map((edge: any, index: number) => {
        const targetNode = nodes.find((n: any) => n.id === edge.targetNodeId)
        const label =
          targetNode?.text?.value ||
          targetNode?.properties?.stateName ||
          `条件 ${index + 1}`
        return {
          id: edge.id,
          label,
          value: edge.properties?.condition || '',
        }
      })
  }

  const collectStateNodeNames = () => {
    const names = new Set<string>()
    if (!lfRef.current) return names
    const graphData = lfRef.current.getGraphData() as any
    ;(graphData.nodes || []).forEach((node: any) => {
      const pattern =
        node.properties?.pattern ||
        (node.type === 'rect' && (node.text?.value?.includes('状态') || node.text?.value === '状态')
          ? 'state'
          : null)
      if (pattern === 'state') {
        const name =
          node.properties?.stateName ||
          (typeof node.text === 'string' ? node.text : node.text?.value) ||
          ''
        if (name.trim()) {
          names.add(name.trim())
        }
      }
    })
    return names
  }

  const getNextStateName = () => {
    const existingNames = collectStateNodeNames()
    let counter = stateNameCounterRef.current
    let candidate = ''
    do {
      candidate = `state${counter}`
      counter += 1
    } while (existingNames.has(candidate))
    stateNameCounterRef.current = counter
    return candidate
  }

  const syncStateNameCounter = () => {
    const existingNames = collectStateNodeNames()
    let maxIndex = 0
    existingNames.forEach((name) => {
      const match = name.match(/state(\d+)/i)
      if (match) {
        const value = parseInt(match[1], 10)
        if (!Number.isNaN(value)) {
          maxIndex = Math.max(maxIndex, value)
        }
      }
    })
    stateNameCounterRef.current = Math.max(stateNameCounterRef.current, maxIndex + 1)
  }

  // 根据事件节点的操作更新下一个状态节点的状态值
  const updateNextStateByEvent = (eventNode: any, operation: string) => {
    if (!lfRef.current || !eventNode) return

    const graphData = lfRef.current.getGraphData() as any
    const edges = graphData.edges || []
    const nodes = graphData.nodes || []

    // 找到从事件节点出发的边
    const outgoingEdges = edges.filter((edge: any) => edge.sourceNodeId === eventNode.id)
    
    outgoingEdges.forEach((edge: any) => {
      // 找到目标节点（应该是状态节点）
      const targetNode = nodes.find((n: any) => n.id === edge.targetNodeId)
      if (targetNode) {
        const targetPattern = targetNode.properties?.pattern || 
          (targetNode.type === 'rect' && targetNode.text?.value?.includes('状态') ? 'state' : null)
        
        if (targetPattern === 'state') {
          // 找到事件节点的前一个状态节点（当前状态）
          const incomingEdges = edges.filter((e: any) => e.targetNodeId === eventNode.id)
          const sourceStateNode = incomingEdges.length > 0 
            ? nodes.find((n: any) => n.id === incomingEdges[0].sourceNodeId)
            : null

          if (sourceStateNode) {
            const sourcePattern = sourceStateNode.properties?.pattern || 
              (sourceStateNode.type === 'rect' && sourceStateNode.text?.value?.includes('状态') ? 'state' : null)
            
            if (sourcePattern === 'state') {
              // 获取源状态节点的当前状态值
              const sourceStateValue = sourceStateNode.properties?.curState !== undefined 
                ? sourceStateNode.properties.curState 
                : nodes.filter((n: any) => {
                    const p = n.properties?.pattern || 
                      (n.type === 'rect' && n.text?.value?.includes('状态') ? 'state' : null)
                    return p === 'state'
                  }).findIndex((n: any) => n.id === sourceStateNode.id)

              // 计算目标状态值
              let targetStateValue = sourceStateValue
              if (operation === '+1') {
                targetStateValue = sourceStateValue + 1
              } else if (operation === '-1') {
                targetStateValue = Math.max(0, sourceStateValue - 1)
              }

              // 更新目标状态节点的状态值
              if (!lfRef.current) return
              const targetNodeModel = lfRef.current.getNodeModelById(targetNode.id)
              if (targetNodeModel) {
                const newProperties = {
                  ...(targetNodeModel.properties || {}),
                  curState: targetStateValue,
                }
                if (!targetNodeModel.properties) {
                  targetNodeModel.properties = {}
                }
                Object.assign(targetNodeModel.properties, newProperties)

                // 更新 selectedNode 如果当前选中的是目标节点
                if (selectedNode && selectedNode.id === targetNode.id) {
                  setSelectedNode({
                    ...selectedNode,
                    properties: newProperties,
                  })
                }
              }
            }
          }
        }
      }
    })

    // 触发自动更新
    latestGenerateFnRef.current?.({ silent: true })
  }

  const handleDownloadStateTable = () => {
    if (!lfRef.current) return
    const data = lfRef.current.getGraphData() as any
    const nodes = data.nodes || []
    
    // 只处理状态节点
    const stateNodes = nodes.filter((node: any) => {
      const pattern = node.properties?.pattern || 
        (node.type === 'rect' && node.text?.value?.includes('状态') ? 'state' : null)
      return pattern === 'state'
    })

    if (stateNodes.length === 0) {
      message.warning('没有找到状态节点')
      return
    }

    // 生成状态结构体数组
    let stateTableCode = `struct StateTable {
    uint8_t (*dir_p)();              // 分支变量地址
    uint8_t dir_v;                   // 分支变量值
    uint8_t event;                   // 事件
    uint8_t cur_state;               // 当前状态
    uint8_t next_state;              // 下一个状态
    uint16_t timeout_s;              // 0为无超时, 0xffff(65535)为不刷新超时
    bool just_do_it;                 // 立马执行
    void (*act_fun)(void *arg);      // 函数指针
};

struct StateTable state_table[] = {\n`
    stateNodes.forEach((node: any, index: number) => {
      const props = node.properties || {}
      stateTableCode += `    {\n`
      stateTableCode += `        .dir_p = ${props.dirPointer || 'NULL'},\n`
      stateTableCode += `        .dir_v = ${props.dirValue || 0},\n`
      stateTableCode += `        .event = ${props.event || 0},\n`
      stateTableCode += `        .cur_state = ${props.curState || index},\n`
      stateTableCode += `        .next_state = ${props.nextState || 0},\n`
      stateTableCode += `        .timeout_s = ${props.timeoutS || 0},\n`
      stateTableCode += `        .just_do_it = ${props.justDoIt ? 'true' : 'false'},\n`
      stateTableCode += `        .act_fun = ${props.actFun || 'NULL'},\n`
      stateTableCode += `    }${index < stateNodes.length - 1 ? ',' : ''}\n`
    })
    stateTableCode += '};\n'

    setStateTablePreview(stateTableCode)

    const blob = new Blob([stateTableCode], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${flowchartName || 'state_table'}.c`
    a.click()
    URL.revokeObjectURL(url)
    message.success('状态结构体数组已下载')
  }

  const isStateNodeSelected = selectedNode?.properties?.pattern === 'state'
  const isEventNodeSelected = selectedNode?.properties?.pattern === 'event'
  const isConditionNodeSelected = selectedNode?.properties?.pattern === 'condition'

  const renderStatePanel = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-700">状态属性</h3>
        <Button
          type="text"
          size="small"
          onClick={() => setSelectedNode(null)}
          className="text-slate-500 hover:text-slate-700"
        >
          ✕
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <Form layout="vertical" size="small" key={`state-${selectedNode?.id}`}>
          <Form.Item label="状态名称">
            <Input
              value={selectedNode?.properties?.stateName || selectedNode?.text?.value || ''}
              onChange={(e) => handlePropertyChange('stateName', e.target.value)}
              placeholder="状态名称"
              allowClear
            />
          </Form.Item>
          <Form.Item label="初始状态">
            <Switch
              checked={selectedNode?.properties?.initialState || false}
              onChange={(checked) => handlePropertyChange('initialState', checked)}
            />
          </Form.Item>
          <Form.Item label="分支变量地址 (dir_p)">
            <Input
              value={selectedNode?.properties?.dirPointer || ''}
              onChange={(e) => handlePropertyChange('dirPointer', e.target.value)}
              placeholder="例如: get_dir()"
              allowClear
            />
          </Form.Item>
          <Form.Item label="分支变量值 (dir_v)">
            <InputNumber
              value={selectedNode?.properties?.dirValue || 0}
              onChange={(value) => handlePropertyChange('dirValue', value || 0)}
              min={0}
              max={255}
              className="w-full"
            />
          </Form.Item>
          <Form.Item label="事件 (event)">
            <InputNumber
              value={selectedNode?.properties?.event || 0}
              onChange={(value) => handlePropertyChange('event', value || 0)}
              min={0}
              max={255}
              className="w-full"
            />
          </Form.Item>
          <Form.Item label="超时时间 (timeout_s)">
            <InputNumber
              value={selectedNode?.properties?.timeoutS || 0}
              onChange={(value) => handlePropertyChange('timeoutS', value || 0)}
              min={0}
              max={65535}
              className="w-full"
            />
            <div className="mt-1 text-xs text-slate-500">0=无超时, 65535=不刷新超时</div>
          </Form.Item>
          <Form.Item label="立即执行 (just_do_it)">
            <Switch
              checked={selectedNode?.properties?.justDoIt || false}
              onChange={(checked) => handlePropertyChange('justDoIt', checked)}
            />
          </Form.Item>
          <Form.Item label="动作函数 (act_fun)">
            <Input
              value={selectedNode?.properties?.actFun || ''}
              onChange={(e) => handlePropertyChange('actFun', e.target.value)}
              placeholder="例如: action_func"
              allowClear
            />
          </Form.Item>
        </Form>
      </div>
    </div>
  )

  const renderEventPanel = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-700">事件属性</h3>
        <Button
          type="text"
          size="small"
          onClick={() => setSelectedNode(null)}
          className="text-slate-500 hover:text-slate-700"
        >
          ✕
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <Form layout="vertical" size="small" key={`event-${selectedNode?.id}`}>
          <Form.Item label="事件名称">
            <Input
              value={selectedNode?.properties?.eventName || selectedNode?.text?.value || ''}
              onChange={(e) => handlePropertyChange('eventName', e.target.value)}
              placeholder="事件名称"
              allowClear
            />
          </Form.Item>
          <Form.Item label="事件值 (event)">
            <InputNumber
              value={selectedNode?.properties?.eventValue || 1}
              onChange={(value) => handlePropertyChange('eventValue', value || 1)}
              min={1}
              max={255}
              className="w-full"
            />
          </Form.Item>
          <Form.Item label="状态操作">
            <Space>
              <Button
                type={selectedNode?.properties?.stateOperation === '+1' ? 'primary' : 'default'}
                onClick={() => {
                  handlePropertyChange('stateOperation', '+1')
                  updateNextStateByEvent(selectedNode, '+1')
                }}
              >
                +1
              </Button>
              <Button
                type={selectedNode?.properties?.stateOperation === '-1' ? 'primary' : 'default'}
                onClick={() => {
                  handlePropertyChange('stateOperation', '-1')
                  updateNextStateByEvent(selectedNode, '-1')
                }}
              >
                -1
              </Button>
            </Space>
            <div className="mt-2 text-xs text-slate-500">
              选择状态操作后，下一个状态节点的状态值会自动更新
            </div>
          </Form.Item>
        </Form>
      </div>
    </div>
  )

  const renderConditionPanel = () => {
    const conditionEdges = getConditionEdges()
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-700">条件属性</h3>
          <Button
            type="text"
            size="small"
            onClick={() => setSelectedNode(null)}
            className="text-slate-500 hover:text-slate-700"
          >
            ✕
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {conditionEdges.length === 0 ? (
            <div className="rounded-lg bg-slate-100/80 px-3 py-4 text-sm text-slate-600">
              该条件节点没有指向其他节点的连线，请先连接后再添加条件。
            </div>
          ) : (
            <Form layout="vertical" size="small" key={`condition-${selectedNode?.id}`}>
              {conditionEdges.map(
                (
                  edge: { id: string; label: string; value: string },
                  index: number,
                ) => (
                <Form.Item
                  key={edge.id}
                  label={`条件 ${index + 1} → ${edge.label}`}
                >
                  <Input
                    value={edge.value}
                    onChange={(e) => handleConditionEdgeChange(edge.id, e.target.value)}
                    placeholder="例如: x > 10"
                    allowClear
                  />
                </Form.Item>
                ),
              )}
            </Form>
          )}
        </div>
      </div>
    )
  }

  let viewerCode = generatedCode
  if (stateTablePreview) {
    const removed = generatedCode.replace(stateTablePreview, '')
    let cleaned = removed
    if (removed === generatedCode) {
      cleaned = generatedCode.replace(/static struct StateTable fsm_user_table\[\][\s\S]*?};\s*/m, '')
    }
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trimStart()
    viewerCode = cleaned || generatedCode
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-100 text-slate-900">
      {/* 顶部工具栏 */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white/90 px-6 py-3 shadow-sm backdrop-blur">
        <div className="flex items-center gap-3">
          <FileTextOutlined className="text-2xl text-indigo-500" />
          <Input
            value={flowchartName}
            onChange={(e) => setFlowchartName(e.target.value)}
            placeholder="流程图名称"
            maxLength={50}
            className="w-64"
          />
        </div>
        <Space size="middle" className="flex items-center">
          <Button 
            icon={<DeleteOutlined />} 
            onClick={handleDeleteSelected} 
            className={toolbarDangerButtonClass}
            title="删除选中的节点或连线 (或按 Delete 键)"
          >
            删除
          </Button>
          <Button icon={<ClearOutlined />} onClick={handleClear} className={toolbarDangerButtonClass}>
            清空
          </Button>
          <Button icon={<DownloadOutlined />} onClick={handleDownload} className={toolbarButtonClass}>
            下载 JSON
          </Button>
          <Button 
            icon={<DownloadOutlined />} 
            onClick={handleDownloadStateTable} 
            className={toolbarButtonClass}
            title="导出状态表数组（仅包含状态节点）"
          >
            导出状态表数组
          </Button>
          <Button
            icon={<CodeOutlined />}
            onClick={handleManualGenerate}
            loading={isGenerating}
            className={primaryButtonClass}
          >
            {isGenerating ? '生成中...' : '生成 C 代码'}
          </Button>
        </Space>
      </div>

      {/* 画布 + 属性面板 + 代码区域 */}
      <div className="flex min-h-0 flex-1 bg-slate-50/80">
        <div className="relative flex min-w-0 flex-1">
          <div ref={refContainer} className="relative h-full w-full min-h-[520px]" />
          {(isStateNodeSelected || isEventNodeSelected || isConditionNodeSelected) && (
            <div className="pointer-events-none absolute inset-0 z-20 flex justify-end p-4">
              <div className="pointer-events-auto flex max-h-full w-[320px] flex-col rounded-2xl border border-slate-200 bg-white/95 shadow-2xl">
                {isStateNodeSelected
                  ? renderStatePanel()
                  : isEventNodeSelected
                  ? renderEventPanel()
                  : renderConditionPanel()}
              </div>
            </div>
          )}
        </div>
        <div className="flex w-[820px] min-w-[580px] flex-col border-l border-slate-200 bg-slate-950 text-slate-100">
          <div className="border-b border-white/10">
            <div className="code-panel-header flex items-center justify-between border-b border-white/5 px-5 py-4">
              <div className="flex items-center gap-2 text-base font-semibold text-white">
                <CodeOutlined className="text-indigo-300" />
                <span>状态表数组</span>
              </div>
              <Space size="small">
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  className={stateTablePreview ? panelButtonActive : panelButtonDisabled}
                  onClick={handleDownloadStateTable}
                  disabled={!stateTablePreview}
                >
                  导出
                </Button>
              </Space>
            </div>
            <div className="px-5 pb-5 pt-4">
              <div className="rounded-xl border border-white/10 bg-slate-900/40 p-3">
                {stateTablePreview ? (
                  <pre className="max-h-[240px] overflow-auto whitespace-pre-wrap text-left font-mono text-[12px] leading-relaxed text-slate-100">
                    {stateTablePreview}
                  </pre>
                ) : (
                  <div className="flex min-h-[120px] items-center justify-center text-sm text-slate-400">
                    拖拽状态节点到画布即可生成状态表数组
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="code-panel-header flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2 text-base font-semibold text-white">
              <CodeOutlined />
              <span>生成的 C 代码</span>
              {isGenerating && <span className="text-xs text-amber-300">更新中...</span>}
            </div>
            <Space size="small">
              <Button
                icon={copied ? <CheckCircleOutlined /> : <CopyOutlined />}
                onClick={handleCopyCode}
                disabled={!generatedCode}
                className={generatedCode ? panelButtonActive : panelButtonDisabled}
              >
                {copied ? '已复制' : '复制'}
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={handleDownloadCode}
                disabled={!generatedCode}
                className={generatedCode ? panelButtonActive : panelButtonDisabled}
              >
                下载
              </Button>
            </Space>
          </div>
          <div className="flex flex-1 flex-col overflow-hidden">
            {viewerCode ? (
              <div className="code-scroll flex h-full flex-1 flex-col overflow-hidden px-5 py-4">
                <div className="flex min-h-[260px] flex-1 flex-col rounded-xl border border-white/10 bg-slate-900/20 p-3">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">
                    完整 C 代码
                  </div>
                  <pre className="flex-1 overflow-auto whitespace-pre text-left font-mono text-[13px] leading-relaxed text-white/95">
                    {viewerCode}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 text-center text-sm text-white/70">
                <p>拖拽左侧节点到画布即可实时生成 C 代码</p>
                <p>也可以点击顶部按钮手动触发生成</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
