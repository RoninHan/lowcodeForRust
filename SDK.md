# LowCodeForC SDK 使用文档

## 简介

LowCodeForC 是一个强大的 Rust SDK，用于从流程图 JSON 生成 C 语言代码。支持 Flowchart JSON 和 LogicFlow JSON 两种格式。

## 安装

在 `Cargo.toml` 中添加依赖：

```toml
[dependencies]
lowcode-for-c = { path = "../lowcodeForRust" }
# 或者从 crates.io（如果已发布）
# lowcode-for-c = "0.1.0"
```

## 快速开始

### 基本使用

```rust
use lowcode_for_c::{CodeGenerator, parse_from_str};

let json = r#"
{
  "name": "示例程序",
  "entry_point": "start1",
  "nodes": [
    {"id": "start1", "type": "start", "next": ["assign1"]},
    {"id": "assign1", "type": "assign", "variable": "x", "expression": "10", "next": ["end1"]},
    {"id": "end1", "type": "end"}
  ]
}"#;

// 解析JSON
let flowchart = parse_from_str(json)?;

// 生成C代码
let mut generator = CodeGenerator::new();
let c_code = generator.generate(&flowchart);
println!("{}", c_code);
```

### 自定义配置

```rust
use lowcode_for_c::{CodeGenerator, CodeGenConfig, CodeGenOptions};

let mut config = CodeGenConfig::default();
config.indent_size = 2;  // 使用2空格缩进
config.includes = vec!["stdio.h".to_string(), "string.h".to_string()];
config.main_function_name = "my_main".to_string();
config.generate_comments = false;

// 代码风格选项
config.style.use_tabs = true;  // 使用制表符
config.style.space_after_if = false;

let mut generator = CodeGenerator::with_config(config);
let c_code = generator.generate(&flowchart);
```

## API 参考

### CodeGenerator

主要的代码生成器结构体。

#### 方法

- `new() -> CodeGenerator`  
  使用默认配置创建生成器。

- `with_config(config: CodeGenConfig) -> CodeGenerator`  
  使用自定义配置创建生成器。

- `generate(&mut self, flowchart: &Flowchart) -> String`  
  生成C代码字符串。

### CodeGenConfig

代码生成配置。

```rust
pub struct CodeGenConfig {
    pub indent_size: usize,              // 缩进大小（默认4）
    pub includes: Vec<String>,            // 头文件列表
    pub main_function_name: String,      // 主函数名（默认"main"）
    pub generate_comments: bool,         // 是否生成注释（默认true）
    pub style: CodeGenOptions,            // 代码风格选项
}
```

### CodeGenOptions

代码风格选项。

```rust
pub struct CodeGenOptions {
    pub use_tabs: bool,                  // 使用制表符而非空格（默认false）
    pub newline_after_function: bool,    // 函数调用后换行（默认false）
    pub space_after_if: bool,             // if后加空格（默认true）
}
```

### 解析函数

- `parse_from_str(json_str: &str) -> Result<Flowchart, ParseError>`  
  从字符串解析JSON。

- `parse_from_file(file_path: &str) -> Result<Flowchart, ParseError>`  
  从文件读取并解析JSON。

- `parse_from_stdin() -> Result<Flowchart, ParseError>`  
  从标准输入读取并解析JSON。

### 错误处理

```rust
use lowcode_for_c::ParseError;

match parse_from_str(json) {
    Ok(flowchart) => {
        // 处理成功
    }
    Err(ParseError::JsonError(e)) => {
        eprintln!("JSON解析错误: {}", e);
    }
    Err(ParseError::IoError(e)) => {
        eprintln!("IO错误: {}", e);
    }
    Err(ParseError::FormatError(msg)) => {
        eprintln!("格式错误: {}", msg);
    }
}
```

## 支持的节点类型

- `start` - 开始节点
- `end` - 结束节点
- `assign` - 赋值节点
- `condition` - 条件判断节点
- `while` - While循环节点
- `for` - For循环节点
- `function_call` - 函数调用节点
- `output` - 输出节点（printf）
- `input` - 输入节点（scanf）

## LogicFlow 支持

SDK 自动支持 LogicFlow 导出的 JSON 格式，只需直接传入 LogicFlow JSON 即可：

```rust
let logicflow_json = r#"
{
  "nodes": [
    {"id": "node1", "type": "start"},
    {"id": "node2", "type": "condition", "properties": {"expression": "x > 0"}}
  ],
  "edges": [
    {"sourceNodeId": "node1", "targetNodeId": "node2"}
  ]
}"#;

let flowchart = parse_from_str(logicflow_json)?;
let mut generator = CodeGenerator::new();
let c_code = generator.generate(&flowchart);
```

## 完整示例

```rust
use lowcode_for_c::{CodeGenerator, CodeGenConfig, parse_from_file};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 从文件解析
    let flowchart = parse_from_file("examples/example1.json")?;
    
    // 自定义配置
    let mut config = CodeGenConfig::default();
    config.indent_size = 2;
    config.includes.push("string.h".to_string());
    
    // 生成代码
    let mut generator = CodeGenerator::with_config(config);
    let c_code = generator.generate(&flowchart);
    
    // 保存到文件
    std::fs::write("output.c", c_code)?;
    
    Ok(())
}
```

## 许可证

MIT License

