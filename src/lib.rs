//! # LowCodeForC SDK
//!
//! 一个强大的C语言代码生成SDK，支持从流程图JSON生成C语言代码。
//!
//! ## 功能特性
//!
//! - 支持多种节点类型（开始/结束、赋值、条件、循环、函数调用等）
//! - 自动生成变量声明和代码结构
//! - 支持LogicFlow JSON格式
//! - 可配置的代码生成选项
//!
//! ## 快速开始
//!
//! ```rust,no_run
//! use lowcode_for_c::{CodeGenerator, CodeGenConfig, parse_from_str};
//!
//! let json = r#"
//! {
//!   "name": "示例",
//!   "entry_point": "start1",
//!   "nodes": [
//!     {"id": "start1", "type": "start", "next": ["end1"]},
//!     {"id": "end1", "type": "end"}
//!   ]
//! }"#;
//!
//! let flowchart = parse_from_str(json).unwrap();
//! let config = CodeGenConfig::default();
//! let mut generator = CodeGenerator::with_config(config);
//! let c_code = generator.generate(&flowchart);
//! println!("{}", c_code);
//! ```

mod generator;
mod logicflow;
mod models;
mod parser;

// 重新导出公共API
pub use generator::{CodeGenerator, CodeGenConfig, CodeGenOptions};
pub use models::{Flowchart, Node, NodeType, Variable};
pub use parser::{parse_from_file, parse_from_str, parse_from_stdin, ParseError};

/// SDK版本号
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_basic_generation() {
        let json = r#"
        {
          "name": "测试",
          "entry_point": "start1",
          "nodes": [
            {"id": "start1", "type": "start", "next": ["end1"]},
            {"id": "end1", "type": "end"}
          ]
        }"#;

        let flowchart = parse_from_str(json).unwrap();
        let mut generator = CodeGenerator::new();
        let code = generator.generate(&flowchart);
        assert!(code.contains("int main()"));
        assert!(code.contains("return 0"));
    }
}

