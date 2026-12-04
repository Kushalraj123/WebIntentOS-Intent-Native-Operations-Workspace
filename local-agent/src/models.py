from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
import uuid


class AgentStatus(str, Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    BUSY = "busy"
    ERROR = "error"
    MAINTENANCE = "maintenance"


class TaskStatus(str, Enum):
    QUEUED = "queued"
    ASSIGNED = "assigned"
    RUNNING = "running"
    PAUSED = "paused"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class TaskPriority(str, Enum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    CRITICAL = "critical"


class IntegrationMethod(str, Enum):
    API = "api"
    OAUTH = "oauth"
    WEBHOOK = "webhook"
    DATABASE = "database"
    BROWSER_AUTOMATION = "browser_automation"
    DESKTOP_UI_AUTOMATION = "desktop_ui_automation"
    ACCESSIBILITY_AUTOMATION = "accessibility_automation"
    OCR_COMPUTER_VISION = "ocr_computer_vision"
    CSV_EXCEL = "csv_excel"
    HUMAN_ASSISTED = "human_assisted"


class ScreenElementType(str, Enum):
    BUTTON = "button"
    INPUT = "input"
    MENU = "menu"
    TABLE = "table"
    DIALOG = "dialog"
    LABEL = "label"
    LINK = "link"
    CHECKBOX = "checkbox"
    RADIO = "radio"
    DROPDOWN = "dropdown"
    TAB = "tab"
    TREE = "tree"
    LIST = "list"
    GRID = "grid"
    CANVAS = "canvas"
    IMAGE = "image"
    TEXT = "text"
    UNKNOWN = "unknown"


class BoundingBox(BaseModel):
    x: int
    y: int
    width: int
    height: int


class ScreenElement(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4())[:8])
    type: ScreenElementType = ScreenElementType.UNKNOWN
    bounds: BoundingBox
    text: Optional[str] = None
    name: Optional[str] = None
    automation_id: Optional[str] = None
    class_name: Optional[str] = None
    control_type: Optional[str] = None
    is_enabled: bool = True
    is_visible: bool = True
    is_clickable: bool = False
    is_editable: bool = False
    children: List["ScreenElement"] = []
    confidence: float = 1.0
    detection_method: str = "accessibility"
    metadata: Dict[str, Any] = {}


ScreenElement.model_rebuild()


class ScreenAnalysis(BaseModel):
    screenshot_id: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    application_name: str
    window_title: str
    bounds: BoundingBox
    elements: List[ScreenElement] = []
    text_content: str = ""
    ocr_confidence: float = 0.0
    analysis_duration_ms: int = 0
    method: str = "accessibility"


class ApplicationProfile(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    display_name: str
    category: str
    version: Optional[str] = None
    installed_path: Optional[str] = None
    executable_name: Optional[str] = None
    window_titles: List[str] = []
    supported_methods: List[IntegrationMethod] = []
    known_capabilities: List[Dict[str, Any]] = []
    last_detected: Optional[datetime] = None
    is_active: bool = True
    metadata: Dict[str, Any] = {}


class AutomationTask(BaseModel):
    task_id: str = Field(default_factory=lambda: f"TASK-{uuid.uuid4().hex[:8].upper()}")
    workflow_id: str
    action_id: str
    integration_id: str
    input: Dict[str, Any] = {}
    target_application: Optional[ApplicationProfile] = None
    priority: TaskPriority = TaskPriority.NORMAL
    timeout_ms: int = 60000
    retry_policy: Dict[str, Any] = Field(default_factory=lambda: {"max_retries": 2, "backoff_ms": 2000})
    verification_required: bool = True
    status: TaskStatus = TaskStatus.QUEUED
    assigned_agent_id: Optional[str] = None
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    assigned_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    progress: float = 0.0


class AgentCapabilities(BaseModel):
    ui_automation: bool = True
    accessibility: bool = True
    ocr: bool = False
    computer_vision: bool = False
    screenshot: bool = True


class ResourceUsage(BaseModel):
    cpu_percent: float = 0.0
    memory_mb: float = 0.0
    disk_mb: float = 0.0


class DesktopAgentInfo(BaseModel):
    agent_id: str
    device_id: str
    device_name: str
    os: str
    os_version: str
    agent_version: str
    status: AgentStatus = AgentStatus.OFFLINE
    last_heartbeat: datetime = Field(default_factory=datetime.utcnow)
    connected_integrations: List[str] = []
    detected_applications: List[ApplicationProfile] = []
    current_task: Optional[Dict[str, Any]] = None
    capabilities: AgentCapabilities = AgentCapabilities()
    resource_usage: ResourceUsage = ResourceUsage()


class HeartbeatPayload(BaseModel):
    agent_id: str
    device_id: str
    status: AgentStatus
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    capabilities: AgentCapabilities
    resource_usage: ResourceUsage
    detected_applications: List[ApplicationProfile] = []
    current_task: Optional[Dict[str, Any]] = None


class TaskAssignmentPayload(BaseModel):
    task: AutomationTask
    backend_config: Dict[str, Any] = {}


class TaskResultPayload(BaseModel):
    task_id: str
    workflow_id: str
    success: bool
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    verification: Optional[Dict[str, Any]] = None
    metrics: Optional[Dict[str, Any]] = None
    trace: List[Dict[str, Any]] = []
    completed_at: datetime = Field(default_factory=datetime.utcnow)


class TaskProgressPayload(BaseModel):
    task_id: str
    progress: float
    message: str = ""
    timestamp: datetime = Field(default_factory=datetime.utcnow)