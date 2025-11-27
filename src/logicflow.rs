use crate::models::{Flowchart, Node, NodeType, Variable};
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;

/// 解析LogicFlow导出的JSON，如果不是LogicFlow格式则返回Ok(None)
pub fn try_parse_logicflow(json_str: &str) -> Result<Option<Flowchart>, Box<dyn std::error::Error>> {
    let raw_value: Value = serde_json::from_str(json_str)?;
    if !looks_like_logicflow(&raw_value) {
        return Ok(None);
    }

    let document: LogicflowDocument = serde_json::from_value(raw_value)?;
    let flowchart = convert_document(document)?;
    Ok(Some(flowchart))
}

fn looks_like_logicflow(value: &Value) -> bool {
    let nodes_ok = value
        .get("nodes")
        .and_then(|nodes| nodes.as_array())
        .map_or(false, |nodes| !nodes.is_empty());
    let edges_ok = value
        .get("edges")
        .map_or(false, |edges| edges.is_array());
    nodes_ok && edges_ok
}

#[derive(Debug, Deserialize)]
struct LogicflowDocument {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    variables: Option<Vec<LogicflowVariable>>,
    #[serde(default)]
    nodes: Vec<LogicflowNode>,
    #[serde(default)]
    edges: Vec<LogicflowEdge>,
}

#[derive(Debug, Deserialize)]
struct LogicflowVariable {
    name: String,
    #[serde(rename = "type")]
    var_type: String,
    #[serde(default)]
    initial_value: Option<String>,
}

impl From<LogicflowVariable> for Variable {
    fn from(value: LogicflowVariable) -> Self {
        Variable {
            name: value.name,
            var_type: value.var_type,
            initial_value: value.initial_value,
        }
    }
}

#[derive(Debug, Deserialize)]
struct LogicflowNode {
    id: String,
    #[serde(rename = "type")]
    node_type: String,
    #[serde(default)]
    properties: Value,
    #[serde(default)]
    text: Option<NodeText>,
}

#[derive(Debug, Deserialize)]
#[serde(untagged)]
enum NodeText {
    Plain(String),
    Rich { value: Option<String> },
}

impl NodeText {
    fn value(&self) -> Option<&str> {
        match self {
            NodeText::Plain(v) => Some(v.as_str()),
            NodeText::Rich { value } => value.as_deref(),
        }
    }
}

#[derive(Debug, Deserialize)]
struct LogicflowEdge {
    #[allow(dead_code)]
    id: String,
    #[serde(rename = "sourceNodeId")]
    source_node_id: String,
    #[serde(rename = "targetNodeId")]
    target_node_id: String,
    #[serde(default)]
    text: Option<EdgeLabel>,
    #[serde(default)]
    label: Option<String>,
    #[serde(default)]
    properties: Value,
}

#[derive(Debug, Deserialize)]
#[serde(untagged)]
enum EdgeLabel {
    Plain(String),
    Rich { value: Option<String>, text: Option<String> },
}

#[derive(Clone, Debug)]
struct EdgeInfo {
    target: String,
    label: Option<String>,
}

impl EdgeLabel {
    fn to_string(&self) -> Option<String> {
        match self {
            EdgeLabel::Plain(v) => {
                let trimmed = v.trim();
                if trimmed.is_empty() {
                    None
                } else {
                    Some(trimmed.to_string())
                }
            }
            EdgeLabel::Rich { value, text } => {
                value
                    .as_ref()
                    .or_else(|| text.as_ref())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
            }
        }
    }
}

fn convert_document(document: LogicflowDocument) -> Result<Flowchart, Box<dyn std::error::Error>> {
    if document.nodes.is_empty() {
        return Err("LogicFlow JSON中没有任何节点".into());
    }

    let mut outgoing: HashMap<String, Vec<EdgeInfo>> = HashMap::new();
    for edge in &document.edges {
        let label = edge
            .label
            .clone()
            .or_else(|| edge.text.as_ref().and_then(|t| t.to_string()))
            .or_else(|| find_string(&edge.properties, "label"))
            .or_else(|| find_string(&edge.properties, "text"));

        outgoing
            .entry(edge.source_node_id.clone())
            .or_default()
            .push(EdgeInfo {
                target: edge.target_node_id.clone(),
                label: label.map(|l| l.to_lowercase()),
            });
    }

    let mut nodes = Vec::with_capacity(document.nodes.len());
    for node in &document.nodes {
        let edges = outgoing.get(&node.id).cloned().unwrap_or_default();
        nodes.push(convert_node(node, edges)?);
    }

    let entry_point = document
        .nodes
        .iter()
        .find(|n| is_entry_node(n))
        .or_else(|| document.nodes.first())
        .map(|n| n.id.clone())
        .ok_or("无法确定入口节点")?;

    let variables = document
        .variables
        .map(|vars| vars.into_iter().map(Variable::from).collect::<Vec<_>>());

    Ok(Flowchart {
        name: document
            .name
            .unwrap_or_else(|| "LogicFlowProgram".to_string()),
        description: document.description,
        variables,
        nodes,
        entry_point,
    })
}

fn convert_node(node: &LogicflowNode, edges: Vec<EdgeInfo>) -> Result<Node, Box<dyn std::error::Error>> {
    let normalized_type = resolve_node_kind(node);
    let mut override_next: Option<Vec<String>> = None;

    let node_type = match normalized_type.as_str() {
        "event" => {
            let event_name = find_any_string(node, &["eventName", "name", "text"])
                .or_else(|| node.text.as_ref().and_then(|t| t.value().map(|s| s.to_string())))
                .unwrap_or_else(|| "event_handler".to_string());
            NodeType::FunctionCall {
                function_name: sanitize_identifier(&event_name),
                arguments: Vec::new(),
                return_var: None,
            }
        }
        "start" => NodeType::Start,
        "end" => NodeType::End,
        "assign" | "assignment" => NodeType::Assign {
            variable: find_any_string(node, &["variable", "var", "name"])
                .unwrap_or_else(|| "tmp".to_string()),
            expression: find_any_string(node, &["expression", "value", "text"])
                .or_else(|| node.text.as_ref().and_then(|t| t.value().map(|s| s.to_string())))
                .unwrap_or_else(|| "0".to_string()),
        },
        "condition" | "if" | "branch" => {
            let expression = find_any_string(node, &["expression", "condition", "text"])
                .or_else(|| node.text.as_ref().and_then(|t| t.value().map(|s| s.to_string())))
                .unwrap_or_else(|| "/* condition */".to_string());
            let mut buckets = classify_edges(&edges);
            let mut fallthrough = Vec::new();
            fallthrough.append(&mut buckets.next);
            fallthrough.append(&mut buckets.unknown);
            if !fallthrough.is_empty() {
                override_next = Some(fallthrough);
            }
            NodeType::Condition {
                expression,
                true_branch: if !buckets.truthy.is_empty() {
                    buckets.truthy.clone()
                } else {
                    buckets.body.clone()
                },
                false_branch: buckets.falsy.clone(),
            }
        }
        "while" => {
            let condition = find_any_string(node, &["expression", "condition", "text"])
                .or_else(|| node.text.as_ref().and_then(|t| t.value().map(|s| s.to_string())))
                .unwrap_or_else(|| "/* loop condition */".to_string());
            let (mut loop_nodes, mut exits) = split_loop_edges(&edges);
            if loop_nodes.is_empty() && !edges.is_empty() {
                loop_nodes.push(edges[0].target.clone());
                exits.extend(edges.iter().skip(1).map(|e| e.target.clone()));
            }
            override_next = if exits.is_empty() { None } else { Some(exits.clone()) };
            NodeType::While { condition, loop_nodes }
        }
        "for" | "loop" => {
            let iterator = find_any_string(node, &["indexVar", "iterator", "counter", "var"])
                .unwrap_or_else(|| "i".to_string());
            let init = find_any_string(node, &["init", "initial", "initializer", "loopInit"])
                .unwrap_or_else(|| format!("int {} = 0", iterator));
            let collection = find_any_string(node, &["iterateOn", "collection", "iterable"])
                .unwrap_or_else(|| "items_count".to_string());
            let condition = find_any_string(node, &["condition", "expression", "loopCondition"])
                .unwrap_or_else(|| format!("{} < {}", iterator, collection));
            let increment = find_any_string(node, &["increment", "step", "loopIncrement"])
                .unwrap_or_else(|| format!("{}++", iterator));

            let (mut loop_nodes, mut exits) = split_loop_edges(&edges);
            if loop_nodes.is_empty() && !edges.is_empty() {
                loop_nodes.push(edges[0].target.clone());
                exits.extend(edges.iter().skip(1).map(|e| e.target.clone()));
            }
            override_next = if exits.is_empty() { None } else { Some(exits.clone()) };

            NodeType::For {
                init,
                condition,
                increment,
                loop_nodes,
            }
        }
        "task" => {
            let raw_name = find_any_string(node, &["function", "function_name", "functionName", "taskName", "endpoint"])
                .unwrap_or_else(|| format!("task_{}", node.id));
            let function_name = sanitize_identifier(&raw_name);
            let mut arguments = Vec::new();
            if let Some(method) = find_any_string(node, &["method", "httpMethod"]) {
                arguments.push(format!("\"{}\"", method));
            }
            if let Some(endpoint) = find_any_string(node, &["endpoint", "path", "url"]) {
                arguments.push(format!("\"{}\"", endpoint));
            }
            NodeType::FunctionCall {
                function_name,
                arguments,
                return_var: find_any_string(node, &["return", "return_var", "result"]),
            }
        }
        "callback" => {
            let raw_name = find_any_string(node, &["callbackName", "function", "name"])
                .unwrap_or_else(|| format!("callback_{}", node.id));
            NodeType::FunctionCall {
                function_name: sanitize_identifier(&raw_name),
                arguments: find_string_list(node, &["arguments", "args"]),
                return_var: None,
            }
        }
        "function_call" | "call" => NodeType::FunctionCall {
            function_name: find_any_string(node, &["function", "function_name", "functionName", "name"])
                .unwrap_or_else(|| "custom_function".to_string()),
            arguments: find_string_list(node, &["arguments", "args", "parameters"]),
            return_var: find_any_string(node, &["return", "return_var", "result"]),
        },
        "output" | "print" | "printf" => NodeType::Output {
            format: find_any_string(node, &["format", "template", "text"])
                .or_else(|| node.text.as_ref().and_then(|t| t.value().map(|s| s.to_string())))
                .unwrap_or_else(|| "%d\n".to_string()),
            values: find_string_list(node, &["values", "variables", "args"]),
        },
        "input" | "read" | "scanf" => NodeType::Input {
            format: find_any_string(node, &["format", "template", "text"])
                .unwrap_or_else(|| "%d".to_string()),
            variables: find_string_list(node, &["variables", "targets", "args"]),
        },
        _ => NodeType::FunctionCall {
            function_name: node.node_type.clone(),
            arguments: Vec::new(),
            return_var: None,
        },
    };

    let next = if let Some(custom) = override_next {
        if custom.is_empty() {
            None
        } else {
            Some(custom)
        }
    } else {
        let mut next_nodes = Vec::new();
        let mut buckets = classify_edges(&edges);
        match node_type {
            NodeType::While { .. } | NodeType::For { .. } => {
                let mut exits = Vec::new();
                exits.append(&mut buckets.falsy);
                exits.append(&mut buckets.next);
                exits.append(&mut buckets.unknown);
                if exits.is_empty() {
                    None
                } else {
                    Some(exits)
                }
            }
            NodeType::Condition { .. } => {
                let mut fallthrough = Vec::new();
                fallthrough.append(&mut buckets.next);
                fallthrough.append(&mut buckets.unknown);
                if fallthrough.is_empty() {
                    None
                } else {
                    Some(fallthrough)
                }
            }
            _ => {
                for edge in edges {
                    next_nodes.push(edge.target);
                }
                if next_nodes.is_empty() {
                    None
                } else {
                    Some(next_nodes)
                }
            }
        }
    };

    Ok(Node {
        id: node.id.clone(),
        node_type,
        next,
    })
}

#[derive(Default)]
struct EdgeBuckets {
    truthy: Vec<String>,
    falsy: Vec<String>,
    body: Vec<String>,
    next: Vec<String>,
    unknown: Vec<String>,
}

fn classify_edges(edges: &[EdgeInfo]) -> EdgeBuckets {
    let mut buckets = EdgeBuckets::default();
    for edge in edges {
        match edge_kind(edge.label.as_deref()) {
            EdgeKind::True => buckets.truthy.push(edge.target.clone()),
            EdgeKind::False => buckets.falsy.push(edge.target.clone()),
            EdgeKind::Body => buckets.body.push(edge.target.clone()),
            EdgeKind::Next => buckets.next.push(edge.target.clone()),
            EdgeKind::Unknown => buckets.unknown.push(edge.target.clone()),
        }
    }
    buckets
}

enum EdgeKind {
    True,
    False,
    Body,
    Next,
    Unknown,
}

fn edge_kind(label: Option<&str>) -> EdgeKind {
    let label = match label {
        Some(l) => l.trim(),
        None => return EdgeKind::Unknown,
    };
    match label.to_lowercase().as_str() {
        "true" | "yes" | "y" | "1" | "t" | "then" => EdgeKind::True,
        "false" | "no" | "n" | "0" | "f" => EdgeKind::False,
        "body" | "loop" | "do" | "inner" => EdgeKind::Body,
        "next" | "exit" | "out" | "after" => EdgeKind::Next,
        _ => EdgeKind::Unknown,
    }
}

fn split_loop_edges(edges: &[EdgeInfo]) -> (Vec<String>, Vec<String>) {
    let mut body = Vec::new();
    let mut exits = Vec::new();
    for edge in edges {
        match edge_kind(edge.label.as_deref()) {
            EdgeKind::Body | EdgeKind::True => body.push(edge.target.clone()),
            EdgeKind::False | EdgeKind::Next => exits.push(edge.target.clone()),
            EdgeKind::Unknown => {}
        }
    }
    (body, exits)
}

fn resolve_node_kind(node: &LogicflowNode) -> String {
    if let Some(pattern) = find_any_string(node, &["pattern", "nodePattern", "nodeType"]) {
        return pattern.to_lowercase();
    }
    node.node_type.to_lowercase()
}

fn is_entry_node(node: &LogicflowNode) -> bool {
    matches!(resolve_node_kind(node).as_str(), "event" | "start")
}

fn sanitize_identifier(raw: &str) -> String {
    let mut result = String::new();
    let mut last_was_underscore = false;
    for ch in raw.chars() {
        if ch.is_ascii_alphanumeric() || ch == '_' {
            result.push(ch);
            last_was_underscore = ch == '_';
        } else if !last_was_underscore {
            result.push('_');
            last_was_underscore = true;
        }
    }
    if result.is_empty() {
        return "fn_node".to_string();
    }
    if result.chars().next().unwrap().is_ascii_digit() {
        result.insert(0, '_');
    }
    result
}

fn find_any_string(node: &LogicflowNode, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(value) = find_string(&node.properties, key) {
            return Some(value);
        }
    }
    None
}

fn find_string(value: &Value, key: &str) -> Option<String> {
    match value {
        Value::Object(map) => {
            if let Some(target) = map.get(key) {
                return match target {
                    Value::String(s) => Some(s.clone()),
                    Value::Number(n) => Some(n.to_string()),
                    Value::Bool(b) => Some(b.to_string()),
                    _ => None,
                };
            }
            for (_k, v) in map {
                if let Some(found) = find_string(v, key) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn find_string_list(node: &LogicflowNode, keys: &[&str]) -> Vec<String> {
    for key in keys {
        if let Some(values) = find_list(&node.properties, key) {
            return values;
        }
    }
    Vec::new()
}

fn find_list(value: &Value, key: &str) -> Option<Vec<String>> {
    match value {
        Value::Object(map) => {
            if let Some(target) = map.get(key) {
                return match target {
                    Value::Array(arr) => Some(
                        arr.iter()
                            .filter_map(|item| match item {
                                Value::String(s) => Some(s.clone()),
                                Value::Number(n) => Some(n.to_string()),
                                Value::Bool(b) => Some(b.to_string()),
                                _ => None,
                            })
                            .collect(),
                    ),
                    Value::String(s) => Some(
                        s.split(',')
                            .map(|item| item.trim().to_string())
                            .filter(|item| !item.is_empty())
                            .collect(),
                    ),
                    _ => None,
                };
            }
            for (_k, v) in map {
                if let Some(found) = find_list(v, key) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

