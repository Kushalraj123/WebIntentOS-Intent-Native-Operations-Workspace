import asyncio
import logging
import platform
import sys
import uuid
from datetime import datetime
from typing import Dict, Any, Optional

import psutil
import wmi

from .config import settings
from .models import (
    DesktopAgentInfo, HeartbeatPayload, AutomationTask, AgentStatus,
    AgentCapabilities, ResourceUsage, ApplicationProfile
)
from .automation.ui_automation import UIAutomationEngine, AccessibilityAutomationEngine
from .screen_understanding.ocr_engine import ScreenUnderstandingEngine, capture_screenshot
from .communication.backend_client import BackendConfig, AgentCommunicator

logging.basicConfig(
    level=getattr(logging, settings.log_level),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[
        logging.FileHandler(settings.log_file),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger(__name__)


class WebIntentOSLocalAgent:
    def __init__(self):
        self.agent_info: Optional[DesktopAgentInfo] = None
        self.communicator: Optional[AgentCommunicator] = None
        self.ui_automation = UIAutomationEngine()
        self.accessibility = AccessibilityAutomationEngine()
        self.screen_understanding = ScreenUnderstandingEngine()
        self.running = False
        self.current_task: Optional[AutomationTask] = None

    async def initialize(self):
        logger.info("Initializing WebIntentOS Local Agent...")

        self._detect_system_info()
        self._detect_capabilities()

        if not settings.is_configured:
            logger.warning("Agent not fully configured. Running in discovery mode.")
            await self._run_discovery_mode()
            return

        backend_config = BackendConfig(
            base_url=settings.backend_url,
            ws_url=settings.backend_ws_url,
            api_key=settings.api_key,
            agent_id=settings.agent_id,
            device_id=settings.device_id,
        )

        self.communicator = AgentCommunicator(backend_config)

        self._register_task_handlers()

        await self.communicator.start()

        await self._register_with_backend()

        self.running = True
        logger.info(f"Agent {self.agent_info.agent_id} started successfully")

        await self._run_main_loop()

    def _detect_system_info(self):
        c = wmi.WMI()
        os_info = c.Win32_OperatingSystem()[0]
        cs_info = c.Win32_ComputerSystem()[0]

        if not settings.agent_id:
            settings.agent_id = f"AGENT-{uuid.uuid4().hex[:8].upper()}"

        if not settings.device_id:
            settings.device_id = cs_info.Name or f"DEVICE-{uuid.uuid4().hex[:8].upper()}"

        if not settings.device_name:
            settings.device_name = cs_info.Name or platform.node()

        self.agent_info = DesktopAgentInfo(
            agent_id=settings.agent_id,
            device_id=settings.device_id,
            device_name=settings.device_name,
            os=os_info.Caption or "Windows",
            os_version=os_info.Version or "",
            agent_version="1.0.0",
            status=AgentStatus.ONLINE,
            capabilities=AgentCapabilities(
                ui_automation=True,
                accessibility=True,
                ocr=settings.ocr_enabled,
                computer_vision=settings.cv_enabled,
                screenshot=True,
            ),
        )

    def _detect_capabilities(self):
        try:
            import pytesseract
            pytesseract.get_tesseract_version()
            self.agent_info.capabilities.ocr = True
        except Exception:
            self.agent_info.capabilities.ocr = False

    async def _run_discovery_mode(self):
        logger.info("Running in discovery mode - detecting installed applications...")
        apps = self._discover_applications()

        for app in apps:
            logger.info(f"Found application: {app.display_name} ({app.name})")

        logger.info("Discovery complete. Configure agent_id, device_id, and api_key to connect to backend.")

    def _discover_applications(self) -> list[ApplicationProfile]:
        apps = []
        c = wmi.WMI()

        known_apps = {
            "excel.exe": ("Microsoft Excel", "Productivity", ["excel", "spreadsheet"]),
            "winword.exe": ("Microsoft Word", "Productivity", ["word", "document"]),
            "powerpnt.exe": ("Microsoft PowerPoint", "Productivity", ["powerpoint", "presentation"]),
            "outlook.exe": ("Microsoft Outlook", "Communication", ["email", "calendar"]),
            "chrome.exe": ("Google Chrome", "Browser", ["web", "browser"]),
            "firefox.exe": ("Mozilla Firefox", "Browser", ["web", "browser"]),
            "msedge.exe": ("Microsoft Edge", "Browser", ["web", "browser"]),
            "notepad.exe": ("Notepad", "Utilities", ["text", "editor"]),
            "calc.exe": ("Calculator", "Utilities", ["calculator"]),
            "cmd.exe": ("Command Prompt", "System", ["terminal", "shell"]),
            "powershell.exe": ("PowerShell", "System", ["terminal", "shell"]),
        }

        for process in c.Win32_Process():
            if process.Name in known_apps:
                name, category, tags = known_apps[process.Name]
                app = ApplicationProfile(
                    name=name,
                    display_name=name,
                    category=category,
                    executable_name=process.Name,
                    installed_path=process.ExecutablePath,
                    window_titles=[f"*{name}*"],
                    supported_methods=["desktop_ui_automation", "accessibility_automation"],
                    known_capabilities=[],
                    metadata={"process_id": process.ProcessId, "tags": tags},
                )
                apps.append(app)

        return apps

    def _register_task_handlers(self):
        handlers = {
            "ui.click": self._handle_click,
            "ui.type": self._handle_type,
            "ui.select": self._handle_select,
            "ui.wait": self._handle_wait,
            "ui.navigate": self._handle_navigate,
            "ui.screenshot": self._handle_screenshot,
            "ui.analyze": self._handle_analyze,
            "ocr.extract": self._handle_ocr_extract,
            "ocr.find_text": self._handle_ocr_find,
            "app.launch": self._handle_launch,
            "app.close": self._handle_close,
            "app.get_state": self._handle_get_state,
        }

        for action_id, handler in handlers.items():
            self.communicator.register_task_handler(action_id, handler)

    async def _register_with_backend(self):
        self._update_resource_usage()
        self._update_detected_applications()

        success = self.communicator.http_client.register_agent(self.agent_info)
        if success:
            logger.info("Successfully registered with backend")
        else:
            logger.warning("Failed to register with backend")

    def _update_resource_usage(self):
        process = psutil.Process()
        self.agent_info.resource_usage = ResourceUsage(
            cpu_percent=process.cpu_percent(),
            memory_mb=process.memory_info().rss / 1024 / 1024,
            disk_mb=psutil.disk_usage(settings.data_dir).used / 1024 / 1024,
        )

    def _update_detected_applications(self):
        apps = self._discover_applications()
        self.agent_info.detected_applications = apps

    async def _run_main_loop(self):
        heartbeat_interval = settings.heartbeat_interval
        task_poll_interval = settings.task_poll_interval

        last_heartbeat = 0
        last_task_poll = 0

        while self.running:
            now = asyncio.get_event_loop().time()

            if now - last_heartbeat >= heartbeat_interval:
                await self._send_heartbeat()
                last_heartbeat = now

            if now - last_task_poll >= task_poll_interval:
                await self._poll_tasks()
                last_task_poll = now

            await asyncio.sleep(1)

    async def _send_heartbeat(self):
        self._update_resource_usage()
        self.agent_info.last_heartbeat = datetime.utcnow()
        self.agent_info.status = AgentStatus.BUSY if self.current_task else AgentStatus.ONLINE

        if self.current_task:
            self.agent_info.current_task = {
                "workflow_id": self.current_task.workflow_id,
                "action_id": self.current_task.action_id,
                "started_at": self.current_task.started_at.isoformat() if self.current_task.started_at else "",
                "progress": self.current_task.progress,
            }

        payload = HeartbeatPayload(
            agent_id=self.agent_info.agent_id,
            device_id=self.agent_info.device_id,
            status=self.agent_info.status,
            capabilities=self.agent_info.capabilities,
            resource_usage=self.agent_info.resource_usage,
            detected_applications=self.agent_info.detected_applications,
            current_task=self.agent_info.current_task,
        )

        self.communicator.http_client.send_heartbeat(payload)

    async def _poll_tasks(self):
        tasks = self.communicator.http_client.fetch_pending_tasks()
        for task in tasks:
            if not self.current_task:
                self.current_task = task
                break

    # Task Handlers
    async def _handle_click(self, task: AutomationTask) -> Dict[str, Any]:
        element_data = task.input.get("element")
        if not element_data:
            return {"success": False, "error": "Element data required"}

        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        from ..models import ScreenElement
        element = ScreenElement(**element_data)
        result = self.ui_automation.click_element(window, element)

        return {
            "success": result.success,
            "data": result.data,
            "error": result.error,
            "before_state": result.before_state,
            "after_state": result.after_state,
        }

    async def _handle_type(self, task: AutomationTask) -> Dict[str, Any]:
        element_data = task.input.get("element")
        text = task.input.get("text", "")
        if not element_data:
            return {"success": False, "error": "Element data required"}

        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        from ..models import ScreenElement
        element = ScreenElement(**element_data)
        result = self.ui_automation.type_text(window, element, text)

        return {
            "success": result.success,
            "data": result.data,
            "error": result.error,
            "before_state": result.before_state,
            "after_state": result.after_state,
        }

    async def _handle_select(self, task: AutomationTask) -> Dict[str, Any]:
        element_data = task.input.get("element")
        value = task.input.get("value", "")
        if not element_data:
            return {"success": False, "error": "Element data required"}

        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        from ..models import ScreenElement
        element = ScreenElement(**element_data)
        result = self.ui_automation.select_dropdown(window, element, value)

        return {
            "success": result.success,
            "data": result.data,
            "error": result.error,
            "before_state": result.before_state,
            "after_state": result.after_state,
        }

    async def _handle_wait(self, task: AutomationTask) -> Dict[str, Any]:
        criteria = task.input.get("criteria", {})
        timeout_ms = task.input.get("timeout_ms", 5000)

        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        element = self.ui_automation.wait_for_element(window, criteria, timeout_ms)
        return {
            "success": element is not None,
            "data": {"element": element.model_dump() if element else None},
            "error": None if element else "Element not found within timeout",
        }

    async def _handle_navigate(self, task: AutomationTask) -> Dict[str, Any]:
        return {"success": False, "error": "Navigation not yet implemented"}

    async def _handle_screenshot(self, task: AutomationTask) -> Dict[str, Any]:
        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        path = settings.screenshots_dir / f"screenshot_{task.task_id}.jpg"
        success = self.ui_automation.take_screenshot(window, str(path))

        return {
            "success": success,
            "data": {"screenshot_path": str(path) if success else None},
            "error": None if success else "Screenshot failed",
        }

    async def _handle_analyze(self, task: AutomationTask) -> Dict[str, Any]:
        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        screenshot = capture_screenshot()
        analysis = self.screen_understanding.analyze_screen(
            screenshot,
            task.target_application.display_name if task.target_application else "Unknown",
            task.target_application.name if task.target_application else "Unknown"
        )

        return {
            "success": True,
            "data": analysis.model_dump(),
        }

    async def _handle_ocr_extract(self, task: AutomationTask) -> Dict[str, Any]:
        screenshot = capture_screenshot()
        ocr_results = self.screen_understanding.ocr.extract_text(screenshot)

        return {
            "success": True,
            "data": {
                "text": " ".join([r.text for r in ocr_results]),
                "elements": [r.__dict__ for r in ocr_results],
            },
        }

    async def _handle_ocr_find(self, task: AutomationTask) -> Dict[str, Any]:
        search_text = task.input.get("text", "")
        screenshot = capture_screenshot()
        matches = self.screen_understanding.find_element_by_text(screenshot, search_text)

        return {
            "success": len(matches) > 0,
            "data": {"matches": [m.model_dump() for m in matches]},
        }

    async def _handle_launch(self, task: AutomationTask) -> Dict[str, Any]:
        executable = task.target_application.executable_name if task.target_application else task.input.get("executable")
        if not executable:
            return {"success": False, "error": "Executable not specified"}

        try:
            app = Application(backend=settings.uia_backend).start(executable)
            return {"success": True, "data": {"process_id": app.process}}
        except Exception as e:
            return {"success": False, "error": str(e)}

    async def _handle_close(self, task: AutomationTask) -> Dict[str, Any]:
        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        try:
            window.close()
            return {"success": True, "data": {"closed": True}}
        except Exception as e:
            return {"success": False, "error": str(e)}

    async def _handle_get_state(self, task: AutomationTask) -> Dict[str, Any]:
        window = self.ui_automation.connect_to_application(task.target_application)
        if not window:
            return {"success": False, "error": "Could not connect to application"}

        info = self.ui_automation.get_window_info(window)
        elements = self.ui_automation.get_screen_elements(window)

        return {
            "success": True,
            "data": {
                "window_info": info,
                "elements": [e.model_dump() for e in elements],
            },
        }

    async def shutdown(self):
        logger.info("Shutting down agent...")
        self.running = False
        if self.communicator:
            await self.communicator.stop()


async def main():
    agent = WebIntentOSLocalAgent()
    try:
        await agent.initialize()
    except KeyboardInterrupt:
        logger.info("Received interrupt signal")
    finally:
        await agent.shutdown()


if __name__ == "__main__":
    asyncio.run(main())