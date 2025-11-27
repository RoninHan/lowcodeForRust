mod logicflow;
mod models;
mod parser;
mod generator;

use std::env;
use std::fs;
use parser::parse_from_file;
use generator::CodeGenerator;

fn main() {
    let args: Vec<String> = env::args().collect();

    if args.len() < 2 {
        eprintln!("用法: {} <JSON文件路径> [输出C文件路径]", args[0]);
        eprintln!("示例: {} flowchart.json output.c", args[0]);
        std::process::exit(1);
    }

    let json_file = &args[1];
    let output_file = args.get(2).map(|s| s.as_str()).unwrap_or("output.c");

    // 解析JSON文件
    let flowchart = match parse_from_file(json_file) {
        Ok(fc) => fc,
        Err(e) => {
            eprintln!("解析JSON文件失败: {}", e);
            std::process::exit(1);
        }
    };

    println!("成功解析流程图: {}", flowchart.name);
    if let Some(desc) = &flowchart.description {
        println!("描述: {}", desc);
    }
    println!("节点数量: {}", flowchart.nodes.len());

    // 生成C代码
    let mut generator = CodeGenerator::new();
    let c_code = generator.generate(&flowchart);

    // 写入输出文件
    match fs::write(output_file, c_code) {
        Ok(_) => {
            println!("成功生成C代码文件: {}", output_file);
        }
        Err(e) => {
            eprintln!("写入文件失败: {}", e);
            std::process::exit(1);
        }
    }
}
