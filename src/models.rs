use serde::{Deserialize, Serialize};

/// 节点类型枚举
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum NodeType {
    /// 开始节点
    #[serde(rename = "start")]
    Start,
    /// 结束节点
    #[serde(rename = "end")]
    End,
    /// 赋值节点
    #[serde(rename = "assign")]
    Assign {
        variable: String,
        expression: String,
    },
    /// 条件判断节点
    #[serde(rename = "condition")]
    Condition {
        expression: String,
        true_branch: Vec<String>,  // 条件为真时的下一个节点ID
        false_branch: Vec<String>, // 条件为假时的下一个节点ID
    },
    /// While循环节点
    #[serde(rename = "while")]
    While {
        condition: String,
        loop_nodes: Vec<String>, // 循环体内的节点ID列表
    },
    /// For循环节点
    #[serde(rename = "for")]
    For {
        init: String,      // 初始化语句
        condition: String, // 循环条件
        increment: String, // 递增语句
        loop_nodes: Vec<String>,
    },
    /// 函数调用节点
    #[serde(rename = "function_call")]
    FunctionCall {
        function_name: String,
        arguments: Vec<String>,
        return_var: Option<String>, // 可选的返回值变量
    },
    /// 输出节点（printf等）
    #[serde(rename = "output")]
    Output {
        format: String,
        values: Vec<String>,
    },
    /// 输入节点（scanf等）
    #[serde(rename = "input")]
    Input {
        format: String,
        variables: Vec<String>,
    },
}

/// 流程图节点
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Node {
    pub id: String,
    #[serde(flatten)]
    pub node_type: NodeType,
    pub next: Option<Vec<String>>, // 下一个节点ID列表（用于顺序执行）
}

/// 流程图定义
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Flowchart {
    pub name: String,
    pub description: Option<String>,
    pub variables: Option<Vec<Variable>>, // 变量声明
    pub nodes: Vec<Node>,
    pub entry_point: String, // 入口节点ID
}

/// 变量声明
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Variable {
    pub name: String,
    pub var_type: String, // "int", "float", "char", "char*" 等
    pub initial_value: Option<String>,
}

