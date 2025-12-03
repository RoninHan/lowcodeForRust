use lowcode_for_c::{CodeGenerator, parse_from_str};
use axum::{
    extract::Json,
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Router,
};
use serde::Serialize;
use serde_json::Value;
use std::env;
use std::net::SocketAddr;
use tokio::net::TcpListener;
use tower_http::cors::{CorsLayer, Any};

#[tokio::main]
async fn main() {
    if let Err(err) = run().await {
        eprintln!("服务器启动失败: {}", err);
    }
}

async fn run() -> Result<(), AppError> {
    // 配置CORS
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/", get(root))
        .route("/health", get(health))
        .route("/generate", post(generate_code))
        .layer(cors);

    let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let port = env::var("PORT").unwrap_or_else(|_| "8080".to_string());
    let addr: SocketAddr = format!("{}:{}", host, port)
        .parse()
        .map_err(|err| AppError::internal(format!("无效的 HOST/PORT: {}", err)))?;

    println!("🚀 服务已启动: http://{}", addr);
    let listener = TcpListener::bind(addr)
        .await
        .map_err(|err| AppError::internal(format!("端口绑定失败: {}", err)))?;
    axum::serve(listener, app)
        .await
        .map_err(|err| AppError::internal(format!("服务运行异常: {}", err)))
}

async fn root() -> &'static str {
    "Rust LowCodeForC 代码生成服务运行中"
}

async fn health() -> &'static str {
    "ok"
}

async fn generate_code(Json(payload): Json<Value>) -> Result<Json<GenerateResponse>, AppError> {
    let json_str =
        serde_json::to_string(&payload).map_err(|err| AppError::internal(err.to_string()))?;
    let flowchart =
        parse_from_str(&json_str).map_err(|err| AppError::bad_request(err.to_string()))?;

    let mut generator = CodeGenerator::new();
    let code = generator.generate(&flowchart);

    Ok(Json(GenerateResponse {
        name: flowchart.name,
        description: flowchart.description,
        node_count: flowchart.nodes.len(),
        code,
    }))
}

#[derive(Serialize)]
struct GenerateResponse {
    name: String,
    description: Option<String>,
    node_count: usize,
    code: String,
}

#[derive(Debug)]
struct AppError {
    status: StatusCode,
    message: String,
}

impl AppError {
    fn bad_request(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            message: msg.into(),
        }
    }

    fn internal(msg: impl Into<String>) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            message: msg.into(),
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}

impl std::error::Error for AppError {}

#[derive(Serialize)]
struct ErrorResponse {
    error: String,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let body = Json(ErrorResponse {
            error: self.message.clone(),
        });
        (self.status, body).into_response()
    }
}
