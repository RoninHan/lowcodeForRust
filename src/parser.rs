use crate::{logicflow, models::Flowchart};
use serde_json;
use std::fmt;

/// 解析错误类型
#[derive(Debug)]
pub enum ParseError {
    /// JSON解析错误
    JsonError(serde_json::Error),
    /// IO错误
    IoError(std::io::Error),
    /// 格式错误
    FormatError(String),
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseError::JsonError(e) => write!(f, "JSON解析错误: {}", e),
            ParseError::IoError(e) => write!(f, "IO错误: {}", e),
            ParseError::FormatError(msg) => write!(f, "格式错误: {}", msg),
        }
    }
}

impl std::error::Error for ParseError {}

impl From<serde_json::Error> for ParseError {
    fn from(err: serde_json::Error) -> Self {
        ParseError::JsonError(err)
    }
}

impl From<std::io::Error> for ParseError {
    fn from(err: std::io::Error) -> Self {
        ParseError::IoError(err)
    }
}

/// 从文件读取JSON并解析为Flowchart
pub fn parse_from_file(file_path: &str) -> Result<Flowchart, ParseError> {
    let content = std::fs::read_to_string(file_path)?;
    parse_from_str(&content)
}

/// 从字符串解析JSON为Flowchart
pub fn parse_from_str(json_str: &str) -> Result<Flowchart, ParseError> {
    match serde_json::from_str::<Flowchart>(json_str) {
        Ok(flowchart) => Ok(flowchart),
        Err(flow_err) => match logicflow::try_parse_logicflow(json_str) {
            Ok(Some(flowchart)) => Ok(flowchart),
            Ok(None) => Err(ParseError::JsonError(flow_err)),
            Err(e) => Err(ParseError::FormatError(e.to_string())),
        },
    }
}

/// 从标准输入读取JSON
pub fn parse_from_stdin() -> Result<Flowchart, ParseError> {
    use std::io::Read;
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input)?;
    parse_from_str(&input)
}
