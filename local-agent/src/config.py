import os
from pathlib import Path
from typing import Optional, List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class AgentSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Agent Identity
    agent_id: str = Field(default="", description="Unique agent identifier")
    device_id: str = Field(default="", description="Unique device identifier")
    device_name: str = Field(default="", description="Human-readable device name")

    # Backend Communication
    backend_url: str = Field(default="http://localhost:5000", description="WebIntentOS backend URL")
    backend_ws_url: str = Field(default="ws://localhost:5000", description="WebSocket URL for real-time communication")
    api_key: str = Field(default="", description="API key for backend authentication")
    heartbeat_interval: int = Field(default=30, description="Heartbeat interval in seconds")
    task_poll_interval: int = Field(default=5, description="Task polling interval in seconds")

    # Security
    encryption_key: str = Field(default="", description="Encryption key for sensitive data")
    allowed_origins: List[str] = Field(default=["http://localhost:5173", "http://127.0.0.1:5173"], description="Allowed CORS origins")

    # Automation Settings
    uia_backend: str = Field(default="uia", description="UI Automation backend (uia/win32)")
    screenshot_quality: int = Field(default=85, description="Screenshot JPEG quality (1-100)")
    max_screenshot_size: int = Field(default=1920, description="Max screenshot dimension")
    ocr_enabled: bool = Field(default=True, description="Enable OCR capabilities")
    ocr_language: str = Field(default="eng", description="Tesseract OCR language")
    cv_enabled: bool = Field(default=False, description="Enable OpenCV computer vision")

    # Resource Limits
    max_memory_mb: int = Field(default=512, description="Maximum memory usage in MB")
    max_cpu_percent: float = Field(default=50.0, description="Maximum CPU usage percent")
    max_concurrent_tasks: int = Field(default=1, description="Maximum concurrent automation tasks")

    # Logging
    log_level: str = Field(default="INFO", description="Logging level")
    log_file: str = Field(default="logs/agent.log", description="Log file path")
    log_retention_days: int = Field(default=7, description="Log retention in days")

    # Paths
    data_dir: Path = Field(default=Path("data"), description="Data directory")
    screenshots_dir: Path = Field(default=Path("data/screenshots"), description="Screenshots directory")
    temp_dir: Path = Field(default=Path("data/temp"), description="Temporary files directory")

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self._ensure_directories()

    def _ensure_directories(self):
        for dir_path in [self.data_dir, self.screenshots_dir, self.temp_dir]:
            dir_path.mkdir(parents=True, exist_ok=True)

    @property
    def is_configured(self) -> bool:
        return bool(self.agent_id and self.device_id and self.api_key)


settings = AgentSettings()