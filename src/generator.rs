use crate::models::{Flowchart, Node, NodeType, Variable};
use std::collections::HashSet;

/// 代码生成配置
#[derive(Debug, Clone)]
pub struct CodeGenConfig {
    /// 缩进大小（空格数）
    pub indent_size: usize,
    /// 要包含的头文件列表
    pub includes: Vec<String>,
    /// 主函数名称
    pub main_function_name: String,
    /// 是否生成注释
    pub generate_comments: bool,
    /// 代码风格选项
    pub style: CodeGenOptions,
}

/// 代码风格选项
#[derive(Debug, Clone)]
pub struct CodeGenOptions {
    /// 使用制表符而不是空格
    pub use_tabs: bool,
    /// 在函数调用后添加换行
    pub newline_after_function: bool,
    /// 在条件语句后添加空格
    pub space_after_if: bool,
}

impl Default for CodeGenConfig {
    fn default() -> Self {
        Self {
            indent_size: 4,
            includes: vec!["stdio.h".to_string(), "stdlib.h".to_string()],
            main_function_name: "main".to_string(),
            generate_comments: true,
            style: CodeGenOptions::default(),
        }
    }
}

impl Default for CodeGenOptions {
    fn default() -> Self {
        Self {
            use_tabs: false,
            newline_after_function: false,
            space_after_if: true,
        }
    }
}

/// C代码生成器
pub struct CodeGenerator {
    config: CodeGenConfig,
    indent_level: usize,
    generated_nodes: HashSet<String>,
}

impl CodeGenerator {
    /// 使用默认配置创建生成器
    pub fn new() -> Self {
        Self::with_config(CodeGenConfig::default())
    }

    /// 使用自定义配置创建生成器
    pub fn with_config(config: CodeGenConfig) -> Self {
        Self {
            config,
            indent_level: 0,
            generated_nodes: HashSet::new(),
        }
    }

    /// 生成完整的C代码
    pub fn generate(&mut self, flowchart: &Flowchart) -> String {
        self.generated_nodes.clear();
        self.indent_level = 0;

        let mut code = String::new();

        // 添加C语言头文件
        for include in &self.config.includes {
            code.push_str(&format!("#include <{}>\n", include));
        }
        if !self.config.includes.is_empty() {
            code.push_str("\n");
        }

        // 生成主函数
        code.push_str(&format!("int {}() {{\n", self.config.main_function_name));
        self.indent_level = 1;

        // 生成变量声明
        if let Some(variables) = &flowchart.variables {
            for var in variables {
                code.push_str(&self.indent());
                code.push_str(&self.generate_variable_declaration(var));
                code.push_str("\n");
            }
            if !variables.is_empty() {
                code.push_str("\n");
            }
        }

        // 从入口点开始生成代码
        if let Some(entry_node) = self.find_node(&flowchart.nodes, &flowchart.entry_point) {
            code.push_str(&self.generate_node_code(entry_node, &flowchart.nodes));
        } else {
            code.push_str(&self.indent());
            if self.config.generate_comments {
                code.push_str("// Error: Entry point not found\n");
            } else {
                code.push_str("// Entry point not found\n");
            }
        }

        self.indent_level = 0;
        code.push_str("    return 0;\n");
        code.push_str("}\n");

        code
    }

    /// 生成变量声明
    fn generate_variable_declaration(&self, var: &Variable) -> String {
        let mut decl = format!("{} {}", var.var_type, var.name);
        if let Some(init) = &var.initial_value {
            decl.push_str(&format!(" = {}", init));
        }
        decl.push_str(";");
        decl
    }

    /// 生成节点代码
    fn generate_node_code(&mut self, node: &Node, all_nodes: &[Node]) -> String {
        let mut code = String::new();

        match &node.node_type {
            NodeType::Start => {
                if self.config.generate_comments {
                    code.push_str(&self.indent());
                    code.push_str("// Start\n");
                }
            }
            NodeType::End => {
                if self.config.generate_comments {
                    code.push_str(&self.indent());
                    code.push_str("// End\n");
                }
                return code; // 结束节点不继续执行
            }
            NodeType::Assign { variable, expression } => {
                code.push_str(&self.indent());
                code.push_str(&format!("{} = {};\n", variable, expression));
            }
            NodeType::Condition {
                expression,
                true_branch,
                false_branch,
            } => {
                code.push_str(&self.indent());
                let space = if self.config.style.space_after_if { " " } else { "" };
                code.push_str(&format!("if{}({}) {{\n", space, expression));
                self.indent_level += 1;

                // 生成true分支
                for next_id in true_branch {
                    if let Some(next_node) = self.find_node(all_nodes, next_id) {
                        code.push_str(&self.generate_node_code(next_node, all_nodes));
                    }
                }

                self.indent_level -= 1;
                code.push_str(&self.indent());
                code.push_str("}");

                if !false_branch.is_empty() {
                    code.push_str(" else {\n");
                    self.indent_level += 1;

                    // 生成false分支
                    for next_id in false_branch {
                        if let Some(next_node) = self.find_node(all_nodes, next_id) {
                            code.push_str(&self.generate_node_code(next_node, all_nodes));
                        }
                    }

                    self.indent_level -= 1;
                    code.push_str(&self.indent());
                    code.push_str("}\n");
                } else {
                    code.push_str("\n");
                }
            }
            NodeType::While { condition, loop_nodes } => {
                code.push_str(&self.indent());
                code.push_str(&format!("while ({}) {{\n", condition));
                self.indent_level += 1;

                // 生成循环体 - 只生成第一个节点，让它通过next链连接
                if let Some(first_id) = loop_nodes.first() {
                    if let Some(loop_node) = self.find_node(all_nodes, first_id) {
                        code.push_str(&self.generate_node_sequence(loop_node, all_nodes, &HashSet::new()));
                    }
                }

                self.indent_level -= 1;
                code.push_str(&self.indent());
                code.push_str("}\n");
            }
            NodeType::For {
                init,
                condition,
                increment,
                loop_nodes,
            } => {
                code.push_str(&self.indent());
                code.push_str(&format!(
                    "for ({}; {}; {}) {{\n",
                    init, condition, increment
                ));
                self.indent_level += 1;

                // 生成循环体 - 只生成第一个节点，让它通过next链连接
                if let Some(first_id) = loop_nodes.first() {
                    if let Some(loop_node) = self.find_node(all_nodes, first_id) {
                        code.push_str(&self.generate_node_sequence(loop_node, all_nodes, &HashSet::new()));
                    }
                }

                self.indent_level -= 1;
                code.push_str(&self.indent());
                code.push_str("}\n");
            }
            NodeType::FunctionCall {
                function_name,
                arguments,
                return_var,
            } => {
                code.push_str(&self.indent());
                let args = arguments.join(", ");
                if let Some(ret_var) = return_var {
                    code.push_str(&format!("{} = {}({});\n", ret_var, function_name, args));
                } else {
                    code.push_str(&format!("{}({});\n", function_name, args));
                }
                if self.config.style.newline_after_function {
                    code.push_str("\n");
                }
            }
            NodeType::Output { format, values } => {
                code.push_str(&self.indent());
                if values.is_empty() {
                    code.push_str(&format!("printf(\"{}\");\n", format));
                } else {
                    let vals = values.join(", ");
                    code.push_str(&format!("printf(\"{}\", {});\n", format, vals));
                }
            }
            NodeType::Input { format, variables } => {
                code.push_str(&self.indent());
                let vars = variables
                    .iter()
                    .map(|v| format!("&{}", v))
                    .collect::<Vec<_>>()
                    .join(", ");
                code.push_str(&format!("scanf(\"{}\", {});\n", format, vars));
            }
        }

        // 处理顺序执行的下一个节点
        if let Some(next_ids) = &node.next {
            for next_id in next_ids {
                if let Some(next_node) = self.find_node(all_nodes, next_id) {
                    // 避免重复生成（防止无限循环）
                    if !self.generated_nodes.contains(&next_node.id) {
                        code.push_str(&self.generate_node_code(next_node, all_nodes));
                    }
                }
            }
        }

        code
    }

    /// 生成节点序列（用于循环体和条件分支）
    /// scope_nodes: 当前作用域内的节点集合，用于限制next的执行范围
    fn generate_node_sequence(
        &mut self,
        node: &Node,
        all_nodes: &[Node],
        scope_nodes: &HashSet<String>,
    ) -> String {
        // 避免重复生成同一个节点
        if self.generated_nodes.contains(&node.id) {
            return String::new();
        }
        self.generated_nodes.insert(node.id.clone());

        let mut code = String::new();

        match &node.node_type {
            NodeType::Start => {
                if self.config.generate_comments {
                    code.push_str(&self.indent());
                    code.push_str("// Start\n");
                }
            }
            NodeType::End => {
                if self.config.generate_comments {
                    code.push_str(&self.indent());
                    code.push_str("// End\n");
                }
                return code;
            }
            NodeType::Assign { variable, expression } => {
                code.push_str(&self.indent());
                code.push_str(&format!("{} = {};\n", variable, expression));
            }
            NodeType::Condition {
                expression,
                true_branch,
                false_branch,
            } => {
                code.push_str(&self.indent());
                let space = if self.config.style.space_after_if { " " } else { "" };
                code.push_str(&format!("if{}({}) {{\n", space, expression));
                self.indent_level += 1;

                // 生成true分支
                for next_id in true_branch {
                    if let Some(next_node) = self.find_node(all_nodes, next_id) {
                        if scope_nodes.contains(next_id) || scope_nodes.is_empty() {
                            code.push_str(&self.generate_node_sequence(next_node, all_nodes, scope_nodes));
                        }
                    }
                }

                self.indent_level -= 1;
                code.push_str(&self.indent());
                code.push_str("}");

                if !false_branch.is_empty() {
                    code.push_str(" else {\n");
                    self.indent_level += 1;

                    // 生成false分支
                    for next_id in false_branch {
                        if let Some(next_node) = self.find_node(all_nodes, next_id) {
                            if scope_nodes.contains(next_id) || scope_nodes.is_empty() {
                                code.push_str(&self.generate_node_sequence(next_node, all_nodes, scope_nodes));
                            }
                        }
                    }

                    self.indent_level -= 1;
                    code.push_str(&self.indent());
                    code.push_str("}\n");
                } else {
                    code.push_str("\n");
                }
            }
            NodeType::While { condition, loop_nodes } => {
                code.push_str(&self.indent());
                code.push_str(&format!("while ({}) {{\n", condition));
                self.indent_level += 1;

                if let Some(first_id) = loop_nodes.first() {
                    if let Some(loop_node) = self.find_node(all_nodes, first_id) {
                        let loop_set: HashSet<String> = loop_nodes.iter().cloned().collect();
                        code.push_str(&self.generate_node_sequence(loop_node, all_nodes, &loop_set));
                    }
                }

                self.indent_level -= 1;
                code.push_str(&self.indent());
                code.push_str("}\n");
            }
            NodeType::For {
                init,
                condition,
                increment,
                loop_nodes,
            } => {
                code.push_str(&self.indent());
                code.push_str(&format!(
                    "for ({}; {}; {}) {{\n",
                    init, condition, increment
                ));
                self.indent_level += 1;

                if let Some(first_id) = loop_nodes.first() {
                    if let Some(loop_node) = self.find_node(all_nodes, first_id) {
                        let loop_set: HashSet<String> = loop_nodes.iter().cloned().collect();
                        code.push_str(&self.generate_node_sequence(loop_node, all_nodes, &loop_set));
                    }
                }

                self.indent_level -= 1;
                code.push_str(&self.indent());
                code.push_str("}\n");
            }
            NodeType::FunctionCall {
                function_name,
                arguments,
                return_var,
            } => {
                code.push_str(&self.indent());
                let args = arguments.join(", ");
                if let Some(ret_var) = return_var {
                    code.push_str(&format!("{} = {}({});\n", ret_var, function_name, args));
                } else {
                    code.push_str(&format!("{}({});\n", function_name, args));
                }
                if self.config.style.newline_after_function {
                    code.push_str("\n");
                }
            }
            NodeType::Output { format, values } => {
                code.push_str(&self.indent());
                if values.is_empty() {
                    code.push_str(&format!("printf(\"{}\");\n", format));
                } else {
                    let vals = values.join(", ");
                    code.push_str(&format!("printf(\"{}\", {});\n", format, vals));
                }
            }
            NodeType::Input { format, variables } => {
                code.push_str(&self.indent());
                let vars = variables
                    .iter()
                    .map(|v| format!("&{}", v))
                    .collect::<Vec<_>>()
                    .join(", ");
                code.push_str(&format!("scanf(\"{}\", {});\n", format, vars));
            }
        }

        // 处理顺序执行的下一个节点（仅在作用域内）
        if let Some(next_ids) = &node.next {
            for next_id in next_ids {
                // 如果指定了作用域，只处理作用域内的节点
                if !scope_nodes.is_empty() && !scope_nodes.contains(next_id) {
                    continue;
                }
                if let Some(next_node) = self.find_node(all_nodes, next_id) {
                    if !self.generated_nodes.contains(&next_node.id) {
                        code.push_str(&self.generate_node_sequence(next_node, all_nodes, scope_nodes));
                    }
                }
            }
        }

        code
    }

    /// 查找节点
    fn find_node<'a>(&self, nodes: &'a [Node], id: &str) -> Option<&'a Node> {
        nodes.iter().find(|n| n.id == id)
    }

    /// 生成缩进
    fn indent(&self) -> String {
        if self.config.style.use_tabs {
            "\t".repeat(self.indent_level)
        } else {
            " ".repeat(self.indent_level * self.config.indent_size)
        }
    }
}

impl Default for CodeGenerator {
    fn default() -> Self {
        Self::new()
    }
}
