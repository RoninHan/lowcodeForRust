use crate::{logicflow, models::Flowchart};
use serde_json;
use std::fs;
use std::io;
use std::io::Read;

/// 从文件读取JSON并解析为Flowchart
pub fn parse_from_file(file_path: &str) -> Result<Flowchart, Box<dyn std::error::Error>> {
    let content = fs::read_to_string(file_path)?;
    parse_from_str(&content)
}

/// 从字符串解析JSON为Flowchart
pub fn parse_from_str(json_str: &str) -> Result<Flowchart, Box<dyn std::error::Error>> {
    match serde_json::from_str::<Flowchart>(json_str) {
        Ok(flowchart) => Ok(flowchart),
        Err(flow_err) => match logicflow::try_parse_logicflow(json_str)? {
            Some(flowchart) => Ok(flowchart),
            None => Err(Box::new(flow_err)),
        },
    }
}

/// 从标准输入读取JSON
pub fn parse_from_stdin() -> Result<Flowchart, Box<dyn std::error::Error>> {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input)?;
    parse_from_str(&input)
}

