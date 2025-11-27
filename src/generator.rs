use crate::models::{Flowchart, Node, NodeType, Variable};
use std::collections::HashSet;

pub struct CodeGenerator {
    indent_level: usize,
    indent_size: usize,
    generated_nodes: HashSet<String>,
}

impl CodeGenerator {
    pub fn new() -> Self {
        Self {
            indent_level: 0,
            indent_size: 4,
            generated_nodes: HashSet::new(),
        }
    }

    /// 生成完整的C代码
    pub fn generate(&mut self, flowchart: &Flowchart) -> String {
        self.generated_nodes.clear();
        self.indent_level = 0;

        let mut code = String::new();

        // 添加C语言头文件
        code.push_str("#include <stdio.h>\n");
        code.push_str("#include <stdlib.h>\n\n");

        // 生成主函数
        code.push_str("int main() {\n");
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
            code.push_str("// Error: Entry point not found\n");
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
                code.push_str(&self.indent());
                code.push_str("// Start\n");
            }
            NodeType::End => {
                code.push_str(&self.indent());
                code.push_str("// End\n");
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
                code.push_str(&format!("if ({}) {{\n", expression));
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
                code.push_str(&self.indent());
                code.push_str("// Start\n");
            }
            NodeType::End => {
                code.push_str(&self.indent());
                code.push_str("// End\n");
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
                code.push_str(&format!("if ({}) {{\n", expression));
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
        " ".repeat(self.indent_level * self.indent_size)
    }
}

impl Default for CodeGenerator {
    fn default() -> Self {
        Self::new()
    }
}

