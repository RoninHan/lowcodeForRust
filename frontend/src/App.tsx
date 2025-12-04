import { useCallback, useEffect, useRef, useState } from 'react'
import LogicFlow from '@logicflow/core'
import { DndPanel, SelectionSelect } from '@logicflow/extension'
import '@logicflow/core/dist/index.css'
import '@logicflow/extension/dist/index.css'
import { Button, message, Space, Input, Modal } from 'antd'
import { 
  ClearOutlined, 
  DownloadOutlined, 
  CodeOutlined, 
  FileTextOutlined,
  CopyOutlined,
  CheckCircleOutlined
} from '@ant-design/icons'
import axios from 'axios'

// 创建带图标的 SVG
const createNodeIcon = (bgColor: string, iconSvg: string) => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
      <defs>
        <linearGradient id="grad-${bgColor.replace('#', '')}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${bgColor};stop-opacity:1" />
          <stop offset="100%" style="stop-color:${bgColor}dd;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#grad-${bgColor.replace('#', '')})" />
      <g transform="translate(24, 24)">${iconSvg}</g>
    </svg>
  `
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const paletteIcons = {
  // 框选工具 - 选择框图标
  selection: createNodeIcon(
    '#475569',
    `<rect x="-10" y="-10" width="20" height="20" fill="none" stroke="#fff" stroke-width="2.5" rx="2"/>
     <circle cx="-6" cy="-6" r="2" fill="#fff"/>`
  ),
  // 开始节点 - 播放按钮
  start: createNodeIcon(
    '#16a34a',
    `<path d="M -6 -8 L -6 8 L 8 0 Z" fill="#fff" stroke="#fff" stroke-width="0.5"/>`
  ),
  // 结束节点 - 停止/方块
  end: createNodeIcon(
    '#dc2626',
    `<rect x="-6" y="-6" width="12" height="12" rx="1.5" fill="#fff"/>`
  ),
  // 条件分支 - 菱形
  condition: createNodeIcon(
    '#fb923c',
    `<path d="M 0 -10 L 10 0 L 0 10 L -10 0 Z" fill="#fff" stroke="#fff" stroke-width="0.5"/>
     <line x1="0" y1="-8" x2="0" y2="8" stroke="#fb923c" stroke-width="1.5"/>`
  ),
  // 循环 - 循环箭头
  loop: createNodeIcon(
    '#a855f7',
    `<path d="M -8 -4 Q -8 -8 -4 -8 Q 0 -8 4 -4 Q 8 0 4 4 Q 0 8 -4 4" 
           fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
     <path d="M 2 4 L 4 4 L 4 6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  // 回调 - 返回箭头
  callback: createNodeIcon(
    '#0ea5e9',
    `<path d="M 6 -6 L -6 0 L 6 6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
     <line x1="-6" y1="0" x2="2" y2="0" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`
  ),
  // API/任务 - 网络/连接图标
  api: createNodeIcon(
    '#6366f1',
    `<circle cx="-4" cy="-4" r="3" fill="none" stroke="#fff" stroke-width="2"/>
     <circle cx="4" cy="-4" r="3" fill="none" stroke="#fff" stroke-width="2"/>
     <circle cx="0" cy="4" r="3" fill="none" stroke="#fff" stroke-width="2"/>
     <line x1="-4" y1="-4" x2="0" y2="4" stroke="#fff" stroke-width="2"/>
     <line x1="4" y1="-4" x2="0" y2="4" stroke="#fff" stroke-width="2"/>
     <line x1="-4" y1="-4" x2="4" y2="-4" stroke="#fff" stroke-width="1.5"/>`
  ),
  // 事件 - 闪电图标
  event: createNodeIcon(
    '#14b8a6',
    `<path d="M -4 -8 L 2 -2 L -2 0 L 4 8 L -2 2 L 2 0 Z" fill="#fff" stroke="#fff" stroke-width="0.5"/>`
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

// 从环境变量获取 API 地址，如果没有则使用默认值
const getApiBaseUrl = () => {
  const envUrl = (import.meta as any).env?.VITE_API_URL
  if (envUrl) {
    console.log('使用环境变量中的 API URL:', envUrl)
    return envUrl
  }
  // 默认使用 8257
  console.log('使用默认 API URL: http://localhost:8257')
  return 'http://localhost:8257'
}

const API_BASE_URL = getApiBaseUrl()

// 尝试多个端口的辅助函数
const tryApiPorts = async (ports: number[]): Promise<string | null> => {
  for (const port of ports) {
    try {
      const response = await axios.get(`http://localhost:${port}/health`, { timeout: 1000 })
      if (response.status === 200) {
        console.log(`找到后端服务在端口 ${port}`)
        return `http://localhost:${port}`
      }
    } catch (e) {
      // 继续尝试下一个端口
    }
  }
  return null
}

export default function App() {
  const refContainer = useRef<HTMLDivElement | null>(null)
  const lfRef = useRef<LogicFlow | null>(null)
  const [flowchartName, setFlowchartName] = useState('我的流程图')
  const [generatedCode, setGeneratedCode] = useState<string>('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const autoUpdateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestGenerateFnRef = useRef<(options?: { silent?: boolean }) => Promise<void>>()

  const generateCode = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!lfRef.current) {
        if (!silent) {
          message.warning('LogicFlow 未初始化')
        }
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

      setIsGenerating(true)

      // 先检测可用端口
      let actualApiUrl = API_BASE_URL
      try {
        await axios.get(`${actualApiUrl}/health`, { timeout: 2000 })
      } catch (healthError: any) {
        console.warn(`端口 ${actualApiUrl} 不可用，尝试其他端口...`)
        const alternativeUrl = await tryApiPorts([8257, 8081, 3001, 5000])
        if (alternativeUrl) {
          actualApiUrl = alternativeUrl
          console.log(`使用备用端口: ${actualApiUrl}`)
        } else {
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
                pattern =
                  textValue.includes('开始') || textValue === '开始'
                    ? 'start'
                    : textValue.includes('事件') || textValue === '事件'
                    ? 'event'
                    : 'end'
              } else if (node.type === 'diamond') {
                pattern = 'condition'
              } else if (node.type === 'rect') {
                const textValue = node.text?.value || node.text || ''
                if (textValue.includes('循环') || textValue === '循环') {
                  pattern = 'loop'
                } else if (textValue.includes('赋值') || textValue === '赋值') {
                  pattern = 'assign'
                } else if (textValue.includes('输入') || textValue === '输入') {
                  pattern = 'input'
                } else if (textValue.includes('输出') || textValue === '输出') {
                  pattern = 'output'
                } else if (textValue.includes('回调') || textValue === '回调') {
                  pattern = 'callback'
                } else if (textValue.includes('API') || textValue.includes('任务')) {
                  pattern = 'task'
                } else {
                  pattern = 'assign'
                }
              } else {
                pattern = 'assign'
              }
            }

            let logicalType = pattern
            if (pattern === 'event') {
              logicalType = 'start'
            }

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

        const response = await axios.post(`${actualApiUrl}/generate`, exportData, {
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
      type: 'circle',
      text: '开始',
      label: '开始节点',
      icon: paletteIcons.start,
      image: paletteIcons.start,
      properties: {
        pattern: 'start',
        status: 'ready',
      },
    },
    {
      type: 'circle',
      text: '结束',
      label: '结束节点',
      icon: paletteIcons.end,
      image: paletteIcons.end,
      properties: {
        pattern: 'end',
        status: 'done',
      },
    },
    {
      type: 'diamond',
      text: '条件',
      label: '条件分支（IF）',
      icon: paletteIcons.condition,
      image: paletteIcons.condition,
      properties: {
        pattern: 'condition',
        trueLabel: 'Yes',
        falseLabel: 'No',
      },
    },
    {
      type: 'rect',
      text: '循环',
      label: '循环控制（FOR）',
      icon: paletteIcons.loop,
      image: paletteIcons.loop,
      properties: {
        pattern: 'loop',
        loopType: 'for-each',
        iterateOn: 'items',
        collectionLengthVar: 'itemsLength',
      },
    },
    {
      type: 'rect',
      text: '回调',
      label: '回调处理',
      icon: paletteIcons.callback,
      image: paletteIcons.callback,
      properties: {
        pattern: 'callback',
        callbackName: 'onComplete',
      },
    },
    {
      type: 'rect',
      text: 'API',
      label: 'API/任务',
      icon: paletteIcons.api,
      image: paletteIcons.api,
      properties: {
        pattern: 'task',
        method: 'POST',
        endpoint: '/api/task',
      },
    },
    {
      type: 'circle',
      text: '事件',
      label: '事件触发',
      icon: paletteIcons.event,
      image: paletteIcons.event,
      properties: {
        pattern: 'event',
        eventName: 'message',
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
      plugins: [DndPanel, SelectionSelect],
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
          <Button icon={<ClearOutlined />} onClick={handleClear} className={toolbarDangerButtonClass}>
            清空
          </Button>
          <Button icon={<DownloadOutlined />} onClick={handleDownload} className={toolbarButtonClass}>
            下载 JSON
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

      {/* 画布 + 代码区域 */}
      <div className="flex min-h-0 flex-1 bg-slate-50/80">
        <div className="relative flex min-w-0 flex-1">
          <div ref={refContainer} className="relative h-full w-full min-h-[520px]" />
        </div>
        <div className="flex w-[420px] min-w-[320px] flex-col border-l border-slate-200 bg-slate-950 text-slate-100">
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
            {generatedCode ? (
              <pre className="code-scroll h-full flex-1 overflow-auto whitespace-pre text-left font-mono text-[13px] leading-relaxed text-white/95 px-5 py-4">
                {generatedCode}
              </pre>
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
