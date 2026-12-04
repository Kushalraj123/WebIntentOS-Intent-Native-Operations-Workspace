import asyncio
import json
import logging
import uuid
from datetime import datetime
from typing import Callable, Dict, Any, Optional, List
from dataclasses import dataclass

import websockets
from websockets.exceptions import ConnectionClosed
import requests

from ..models import (
    DesktopAgentInfo, HeartbeatPayload, AutomationTask, TaskResultPayload,
    TaskProgressPayload, AgentStatus, ApplicationProfile
)
from ..config import settings

logger = logging.getLogger(__name__)


@dataclass
class BackendConfig:
    base_url: str
    ws_url: str
    api_key: str
    agent_id: str
    device_id: str


class BackendClient:
    def __init__(self, config: BackendConfig):
        self.config = config
        self.session = requests.Session()
        self.session.headers.update({
            "Authorization": f"Bearer {config.api_key}",
            "Content-Type": "application/json",
            "X-Agent-ID": config.agent_id,
            "X-Device-ID": config.device_id,
        })
        self.ws: Optional[websockets.WebSocketClientProtocol] = None
        self.ws_connected = False
        self.message_handlers: Dict[str, Callable] = {}
        self.reconnect_task: Optional[asyncio.Task] = None
        self.should_reconnect = True

    def register_agent(self, agent_info: DesktopAgentInfo) -> bool:
        try:
            response = self.session.post(
                f"{self.config.base_url}/api/integrations/agents/heartbeat",
                json=agent_info.model_dump(),
                timeout=10
            )
            return response.status_code == 200
        except Exception as e:
            logger.error(f"Failed to register agent: {e}")
            return False

    def send_heartbeat(self, payload: HeartbeatPayload) -> bool:
        try:
            response = self.session.post(
                f"{self.config.base_url}/api/integrations/agents/heartbeat",
                json=payload.model_dump(),
                timeout=10
            )
            return response.status_code == 200
        except Exception as e:
            logger.error(f"Heartbeat failed: {e}")
            return False

    def complete_task(self, payload: TaskResultPayload) -> bool:
        try:
            response = self.session.post(
                f"{self.config.base_url}/api/integrations/tasks/{payload.task_id}/complete",
                json=payload.model_dump(),
                timeout=30
            )
            return response.status_code == 200
        except Exception as e:
            logger.error(f"Task completion failed: {e}")
            return False

    def update_task_progress(self, payload: TaskProgressPayload) -> bool:
        try:
            response = self.session.post(
                f"{self.config.base_url}/api/integrations/tasks/{payload.task_id}/progress",
                json=payload.model_dump(),
                timeout=10
            )
            return response.status_code == 200
        except Exception as e:
            logger.error(f"Progress update failed: {e}")
            return False

    def fetch_pending_tasks(self) -> List[AutomationTask]:
        try:
            response = self.session.get(
                f"{self.config.base_url}/api/integrations/tasks",
                params={"status": "assigned", "agentId": self.config.agent_id},
                timeout=10
            )
            if response.status_code == 200:
                data = response.json()
                return [AutomationTask(**task) for task in data.get("tasks", [])]
        except Exception as e:
            logger.error(f"Failed to fetch tasks: {e}")
        return []


class WebSocketClient:
    def __init__(self, config: BackendConfig, on_message: Callable[[Dict[str, Any]], None]):
        self.config = config
        self.on_message = on_message
        self.ws: Optional[websockets.WebSocketClientProtocol] = None
        self.connected = False
        self.should_reconnect = True
        self.reconnect_delay = 5

    async def connect(self):
        uri = f"{self.config.ws_url}/ws/agents/{self.config.agent_id}?token={self.config.api_key}"
        try:
            self.ws = await websockets.connect(uri, ping_interval=20, ping_timeout=10)
            self.connected = True
            logger.info("WebSocket connected to backend")
            await self._listen()
        except Exception as e:
            logger.error(f"WebSocket connection failed: {e}")
            self.connected = False
            if self.should_reconnect:
                await self._reconnect()

    async def _listen(self):
        try:
            async for message in self.ws:
                try:
                    data = json.loads(message)
                    self.on_message(data)
                except json.JSONDecodeError:
                    logger.warning("Received invalid JSON")
        except ConnectionClosed:
            logger.warning("WebSocket connection closed")
        except Exception as e:
            logger.error(f"WebSocket listen error: {e}")
        finally:
            self.connected = False
            if self.should_reconnect:
                await self._reconnect()

    async def _reconnect(self):
        logger.info(f"Reconnecting in {self.reconnect_delay} seconds...")
        await asyncio.sleep(self.reconnect_delay)
        self.reconnect_delay = min(self.reconnect_delay * 2, 60)
        await self.connect()

    async def send(self, data: Dict[str, Any]):
        if self.ws and self.connected:
            try:
                await self.ws.send(json.dumps(data))
            except Exception as e:
                logger.error(f"WebSocket send failed: {e}")

    async def close(self):
        self.should_reconnect = False
        if self.ws:
            await self.ws.close()
            self.connected = False


class AgentCommunicator:
    def __init__(self, config: BackendConfig):
        self.config = config
        self.http_client = BackendClient(config)
        self.ws_client: Optional[WebSocketClient] = None
        self.task_handlers: Dict[str, Callable] = {}
        self.running = False

    async def start(self):
        self.running = True
        self.ws_client = WebSocketClient(self.config, self._handle_ws_message)
        await self.ws_client.connect()

    async def stop(self):
        self.running = False
        if self.ws_client:
            await self.ws_client.close()

    def _handle_ws_message(self, data: Dict[str, Any]):
        msg_type = data.get("type")
        if msg_type == "task_assignment":
            task = AutomationTask(**data.get("task", {}))
            asyncio.create_task(self._execute_task(task))
        elif msg_type == "task_cancel":
            task_id = data.get("task_id")
            self._cancel_task(task_id)
        elif msg_type == "ping":
            asyncio.create_task(self.ws_client.send({"type": "pong", "timestamp": datetime.utcnow().isoformat()}))

    async def _execute_task(self, task: AutomationTask):
        handler = self.task_handlers.get(task.action_id)
        if not handler:
            logger.error(f"No handler for action: {task.action_id}")
            await self._report_failure(task, f"No handler for action: {task.action_id}")
            return

        try:
            task.status = "running"
            task.started_at = datetime.utcnow()
            await self._send_progress(task, 0.1, "Starting task")

            result = await handler(task)

            task.status = "completed" if result.success else "failed"
            task.completed_at = datetime.utcnow()
            task.result = result.model_dump() if hasattr(result, 'model_dump') else result

            if result.success:
                await self._report_success(task, result)
            else:
                await self._report_failure(task, result.error or "Unknown error")

        except Exception as e:
            logger.error(f"Task execution error: {e}")
            await self._report_failure(task, str(e))

    async def _send_progress(self, task: AutomationTask, progress: float, message: str):
        payload = TaskProgressPayload(
            task_id=task.task_id,
            progress=progress,
            message=message
        )
        self.http_client.update_task_progress(payload)
        if self.ws_client:
            await self.ws_client.send({
                "type": "task_progress",
                "task_id": task.task_id,
                "progress": progress,
                "message": message,
            })

    async def _report_success(self, task: AutomationTask, result: Any):
        payload = TaskResultPayload(
            task_id=task.task_id,
            workflow_id=task.workflow_id,
            success=True,
            result=result.data if hasattr(result, 'data') else result,
            verification=result.verification if hasattr(result, 'verification') else None,
            metrics=result.metrics if hasattr(result, 'metrics') else None,
            trace=result.trace if hasattr(result, 'trace') else [],
        )
        self.http_client.complete_task(payload)

    async def _report_failure(self, task: AutomationTask, error: str):
        payload = TaskResultPayload(
            task_id=task.task_id,
            workflow_id=task.workflow_id,
            success=False,
            error=error,
        )
        self.http_client.complete_task(payload)

    def _cancel_task(self, task_id: str):
        pass

    def register_task_handler(self, action_id: str, handler: Callable):
        self.task_handlers[action_id] = handler