# LowCodeForC - C语言代码生成器

一个基于Rust开发的强大代码生成器SDK和Web服务，可以通过JSON配置文件生成C语言逻辑代码。该工具旨在支持从流程图转换为JSON，再生成C代码的完整工作流。

## 特性

- 📦 **SDK模式**: 可作为库集成到其他Rust项目中
- 🌐 **Web服务**: 提供HTTP API服务
- 🎨 **可视化编辑器**: React + LogicFlow 前端界面
- 🔄 **多格式支持**: 支持Flowchart JSON和LogicFlow JSON
- ⚙️ **可配置**: 支持自定义代码风格、缩进、头文件等
- 🎯 **类型安全**: 完整的错误处理和类型系统

## 功能特性

- ✅ 支持多种节点类型：
  - 开始/结束节点
  - 赋值节点
  - 条件判断节点（if/else）
  - While循环节点
  - For循环节点
  - 函数调用节点
  - 输入/输出节点（scanf/printf）

- ✅ 自动生成变量声明
- ✅ 智能代码缩进
- ✅ 防止无限循环的节点生成
- ✅ 支持直接解析 LogicFlow 导出的 JSON

## 安装

### 作为SDK使用

在 `Cargo.toml` 中添加依赖：

```toml
[dependencies]
lowcode-for-c = { path = "../lowcodeForRust" }
```

### 作为Web服务使用

确保已安装Rust（推荐使用rustup）：

```bash
# 克隆或下载项目后
cd lowcodeForRust
cargo build --release
```

详细SDK使用文档请参考 [SDK.md](SDK.md)

### 作为SDK使用示例

```rust
use lowcode_for_c::{CodeGenerator, parse_from_str};

let json = r#"
{
  "name": "示例",
  "entry_point": "start1",
  "nodes": [
    {"id": "start1", "type": "start", "next": ["end1"]},
    {"id": "end1", "type": "end"}
  ]
}"#;

let flowchart = parse_from_str(json)?;
let mut generator = CodeGenerator::new();
let c_code = generator.generate(&flowchart);
```

更多示例请运行：`cargo run --example sdk_example`

## 使用方法

### 启动 Web 服务

```bash
# 默认监听 0.0.0.0:8080，可通过 HOST / PORT 环境变量覆盖
cargo run --release
# HOST=127.0.0.1 PORT=9000 cargo run --release
```

服务启动后暴露以下端点：

| 方法 | 路径        | 说明                              |
| ---- | ----------- | --------------------------------- |
| GET  | `/`         | 简单欢迎信息                      |
| GET  | `/health`   | 健康检查，返回 `ok`               |
| POST | `/generate` | 请求体为 Flowchart/LogicFlow JSON，响应包含生成的 C 代码 |

### 调用示例

```bash
curl -X POST http://localhost:8080/generate \
  -H "Content-Type: application/json" \
  --data @examples/logicflow_example.json
```

响应示例：

```json
{
  "name": "LogicFlow条件判断示例",
  "description": "演示如何使用LogicFlow导出的JSON直接生成C代码",
  "node_count": 6,
  "code": "#include <stdio.h>\\n..."
}
```

## JSON格式说明

当前支持两类输入格式：

1. **Flowchart JSON**（项目内置格式，便于直接描述控制流）
2. **LogicFlow JSON**（来自 LogicFlow/SVG Low-code 流程图工具的原生导出）

程序会自动尝试先解析 Flowchart JSON，如果失败则退回到 LogicFlow JSON 解析器。

### Flowchart JSON结构

```json
{
  "name": "流程图名称",
  "description": "可选的描述信息",
  "variables": [
    {
      "name": "变量名",
      "var_type": "int|float|char|char*",
      "initial_value": "初始值（可选）"
    }
  ],
  "entry_point": "入口节点ID",
  "nodes": [
    // 节点数组
  ]
}
```

### 节点类型

#### 1. 开始节点
```json
{
  "id": "start1",
  "type": "start",
  "next": ["下一个节点ID"]
}
```

#### 2. 结束节点
```json
{
  "id": "end1",
  "type": "end"
}
```

#### 3. 赋值节点
```json
{
  "id": "assign1",
  "type": "assign",
  "variable": "变量名",
  "expression": "表达式",
  "next": ["下一个节点ID"]
}
```

#### 4. 条件判断节点
```json
{
  "id": "condition1",
  "type": "condition",
  "expression": "条件表达式",
  "true_branch": ["条件为真时的节点ID"],
  "false_branch": ["条件为假时的节点ID"],
  "next": ["条件执行后的下一个节点ID（可选）"]
}
```

#### 5. While循环节点
```json
{
  "id": "loop1",
  "type": "while",
  "condition": "循环条件",
  "loop_nodes": ["循环体内的节点ID列表"],
  "next": ["循环后的下一个节点ID"]
}
```

#### 6. For循环节点
```json
{
  "id": "loop1",
  "type": "for",
  "init": "初始化语句",
  "condition": "循环条件",
  "increment": "递增语句",
  "loop_nodes": ["循环体内的节点ID列表"],
  "next": ["循环后的下一个节点ID"]
}
```

#### 7. 函数调用节点
```json
{
  "id": "func1",
  "type": "function_call",
  "function_name": "函数名",
  "arguments": ["参数1", "参数2"],
  "return_var": "返回值变量（可选）",
  "next": ["下一个节点ID"]
}
```

#### 8. 输出节点
```json
{
  "id": "output1",
  "type": "output",
  "format": "格式字符串（如：%d\\n）",
  "values": ["要输出的变量列表"],
  "next": ["下一个节点ID"]
}
```

#### 9. 输入节点
```json
{
  "id": "input1",
  "type": "input",
  "format": "格式字符串（如：%d）",
  "variables": ["要读取的变量列表"],
  "next": ["下一个节点ID"]
}
```

### LogicFlow 原生JSON

LogicFlow 默认以 `nodes` + `edges` 形式描述流程图。只需确保每个节点的 `type` 与工具箱中的类型一致（如 `start`、`condition`、`output` 等），并在 `properties` 内补充必要的参数（如条件表达式、printf 格式串等）。分支边可通过 `text.value` 或 `label` 标识为 `true` / `false` / `loop` 等含义。

> ✅ 现在也支持读取 LogicFlow 自带的 `properties.pattern` 字段：  
> `event` → 生成同名函数调用；`start/end` → Start/End 节点；`loop` → 自动推断 while/for；`condition` → 判断节点；`task`/`callback` → 函数调用（`method` / `endpoint` / `callbackName` 会被转换成 C 函数名及参数）。

简化示例：

```json
{
  "name": "LogicFlow条件判断示例",
  "nodes": [
    { "id": "node_start", "type": "start" },
    {
      "id": "node_condition",
      "type": "condition",
      "properties": { "expression": "x > 0" },
      "text": { "value": "x > 0 ?" }
    },
    {
      "id": "node_positive",
      "type": "output",
      "properties": { "format": "正数\\n" }
    }
  ],
  "edges": [
    {
      "sourceNodeId": "node_condition",
      "targetNodeId": "node_positive",
      "text": { "value": "true" }
    }
  ]
}
```

> 提示：LogicFlow JSON 中的 `variables` 数组（若存在）会自动转为 C 变量声明；缺失时可在 Flowchart 层自行补充。

## 示例

项目包含五个示例JSON文件：

1. **example1.json** - 计算1到10的和
2. **example2.json** - 判断数字正负性
3. **example3.json** - For循环打印数字
4. **logicflow_example.json** - LogicFlow 条件判断示例
5. **logicflow_complex.json** - LogicFlow 事件 + 循环 + API + 回调综合示例

运行示例：

```bash
curl -X POST http://localhost:8080/generate \
  -H "Content-Type: application/json" \
  --data @examples/example1.json
```

## 项目结构

```
lowcodeForRust/
├── Cargo.toml          # Rust项目配置和依赖
├── README.md           # 本文件
├── SDK.md              # SDK使用文档
├── src/                # Rust后端代码
│   ├── lib.rs          # SDK库入口
│   ├── main.rs         # Web服务入口
│   ├── models.rs       # 数据模型定义
│   ├── logicflow.rs    # LogicFlow JSON 转换器
│   ├── parser.rs       # JSON解析模块
│   └── generator.rs    # C代码生成器
├── frontend/           # React前端项目
│   ├── package.json    # 前端依赖配置
│   ├── vite.config.ts  # Vite配置
│   ├── tsconfig.json   # TypeScript配置
│   ├── src/
│   │   ├── App.tsx     # 主应用组件
│   │   ├── components/ # React组件
│   │   │   ├── FlowchartEditor.tsx  # LogicFlow编辑器
│   │   │   ├── CodeViewer.tsx       # 代码查看器
│   │   │   └── Header.tsx           # 头部组件
│   │   └── main.tsx    # 入口文件
│   └── README.md       # 前端说明文档
└── examples/           # 示例文件
    ├── example1.json
    ├── example2.json
    ├── example3.json
    ├── logicflow_example.json
    ├── logicflow_complex.json
    └── sdk_example.rs  # SDK使用示例
```

## SDK特性

- ✅ 完整的类型安全API
- ✅ 可配置的代码生成选项
- ✅ 支持自定义缩进、头文件、函数名
- ✅ 完整的错误处理
- ✅ 支持Flowchart和LogicFlow两种JSON格式
- ✅ 详细的文档和示例

## 开发计划

- [ ] 支持更多C语言特性（数组、指针、结构体等）
- [ ] 支持自定义函数定义
- [ ] 优化代码生成逻辑
- [ ] 添加错误检查和验证
- [x] 支持从流程图工具直接导出JSON（LogicFlow）
- [x] 独立SDK模式
- [x] 可配置的代码生成选项

## 许可证

MIT License

