//! SDK使用示例
//!
//! 运行: cargo run --example sdk_example

use lowcode_for_c::{CodeGenerator, CodeGenConfig, parse_from_str};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 示例1: 基本使用
    println!("=== 示例1: 基本使用 ===");
    let json = r#"
    {
      "name": "简单示例",
      "entry_point": "start1",
      "nodes": [
        {"id": "start1", "type": "start", "next": ["assign1"]},
        {"id": "assign1", "type": "assign", "variable": "x", "expression": "10", "next": ["output1"]},
        {"id": "output1", "type": "output", "format": "x = %d\\n", "values": ["x"], "next": ["end1"]},
        {"id": "end1", "type": "end"}
      ]
    }"#;

    let flowchart = parse_from_str(json)?;
    let mut generator = CodeGenerator::new();
    let c_code = generator.generate(&flowchart);
    println!("{}", c_code);

    // 示例2: 自定义配置
    println!("\n=== 示例2: 自定义配置 ===");
    let mut config = CodeGenConfig::default();
    config.indent_size = 2;
    config.main_function_name = "custom_main".to_string();
    config.includes = vec!["stdio.h".to_string(), "stdlib.h".to_string(), "string.h".to_string()];
    config.style.use_tabs = false;
    config.style.space_after_if = true;

    let mut generator = CodeGenerator::with_config(config);
    let c_code = generator.generate(&flowchart);
    println!("{}", c_code);

    // 示例3: 条件判断
    println!("\n=== 示例3: 条件判断 ===");
    let json2 = r#"
    {
      "name": "条件判断示例",
      "variables": [{"name": "x", "var_type": "int", "initial_value": "0"}],
      "entry_point": "start1",
      "nodes": [
        {"id": "start1", "type": "start", "next": ["input1"]},
        {"id": "input1", "type": "input", "format": "%d", "variables": ["x"], "next": ["condition1"]},
        {
          "id": "condition1",
          "type": "condition",
          "expression": "x > 0",
          "true_branch": ["output1"],
          "false_branch": ["output2"]
        },
        {"id": "output1", "type": "output", "format": "正数\\n", "next": ["end1"]},
        {"id": "output2", "type": "output", "format": "非正数\\n", "next": ["end1"]},
        {"id": "end1", "type": "end"}
      ]
    }"#;

    let flowchart2 = parse_from_str(json2)?;
    let mut generator2 = CodeGenerator::new();
    let c_code2 = generator2.generate(&flowchart2);
    println!("{}", c_code2);

    Ok(())
}

