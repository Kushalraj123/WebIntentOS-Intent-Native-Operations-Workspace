import time
import logging
from typing import List, Optional, Dict, Any, Tuple
from dataclasses import dataclass

import pywinauto
from pywinauto import Application, Desktop
from pywinauto.findwindows import ElementNotFoundError
from pywinauto.controls.uiawrapper import UIAWrapper

from ..models import ScreenElement, ScreenElementType, BoundingBox, ApplicationProfile, ScreenAnalysis
from ..config import settings

logger = logging.getLogger(__name__)


@dataclass
class AutomationResult:
    success: bool
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    before_state: Optional[Dict[str, Any]] = None
    after_state: Optional[Dict[str, Any]] = None
    verification: Optional[Dict[str, Any]] = None
    metrics: Optional[Dict[str, Any]] = None
    trace: List[Dict[str, Any]] = None


class UIAutomationEngine:
    def __init__(self):
        self.backend = settings.uia_backend
        self.app_cache: Dict[str, Application] = {}
        self.window_cache: Dict[str, UIAWrapper] = {}

    def connect_to_application(self, app_profile: ApplicationProfile) -> Optional[UIAWrapper]:
        try:
            if app_profile.executable_name:
                app = Application(backend=self.backend).connect(
                    path=app_profile.executable_name, timeout=10
                )
            elif app_profile.installed_path:
                app = Application(backend=self.backend).connect(
                    path=app_profile.installed_path, timeout=10
                )
            else:
                for title_pattern in app_profile.window_titles:
                    try:
                        app = Application(backend=self.backend).connect(
                            title_re=title_pattern.replace("*", ".*"), timeout=5
                        )
                        break
                    except ElementNotFoundError:
                        continue
                else:
                    return None

            window = app.top_window()
            self.window_cache[app_profile.name] = window
            return window

        except Exception as e:
            logger.error(f"Failed to connect to application {app_profile.name}: {e}")
            return None

    def find_window_by_title(self, title_pattern: str) -> Optional[UIAWrapper]:
        try:
            windows = Desktop(backend=self.backend).windows(title_re=title_pattern.replace("*", ".*"))
            return windows[0] if windows else None
        except Exception as e:
            logger.error(f"Failed to find window by title {title_pattern}: {e}")
            return None

    def get_screen_elements(self, window: UIAWrapper, max_depth: int = 10) -> List[ScreenElement]:
        elements = []

        def traverse(element: UIAWrapper, depth: int = 0):
            if depth > max_depth:
                return

            try:
                rect = element.rectangle()
                bounds = BoundingBox(
                    x=rect.left,
                    y=rect.top,
                    width=rect.width(),
                    height=rect.height(),
                )

                element_type = self._map_control_type(element)
                screen_element = ScreenElement(
                    type=element_type,
                    bounds=bounds,
                    text=element.window_text() or None,
                    name=element.element_info.name or None,
                    automation_id=element.element_info.automation_id or None,
                    class_name=element.element_info.class_name or None,
                    control_type=element.element_info.control_type or None,
                    is_enabled=element.is_enabled(),
                    is_visible=element.is_visible(),
                    is_clickable=element_type in [
                        ScreenElementType.BUTTON, ScreenElementType.LINK,
                        ScreenElementType.CHECKBOX, ScreenElementType.RADIO,
                        ScreenElementType.TAB, ScreenElementType.MENU
                    ],
                    is_editable=element_type in [ScreenElementType.INPUT],
                    confidence=1.0,
                    detection_method="accessibility",
                )

                elements.append(screen_element)

                for child in element.children():
                    traverse(child, depth + 1)

            except Exception as e:
                logger.debug(f"Failed to process element: {e}")

        traverse(window)
        return elements

    def _map_control_type(self, element: UIAWrapper) -> ScreenElementType:
        control_type = element.element_info.control_type or ""
        class_name = element.element_info.class_name or ""

        type_mapping = {
            "Button": ScreenElementType.BUTTON,
            "Edit": ScreenElementType.INPUT,
            "Menu": ScreenElementType.MENU,
            "MenuBar": ScreenElementType.MENU,
            "MenuItem": ScreenElementType.MENU,
            "List": ScreenElementType.LIST,
            "ListItem": ScreenElementType.LIST,
            "Table": ScreenElementType.TABLE,
            "DataGrid": ScreenElementType.GRID,
            "Tree": ScreenElementType.TREE,
            "TreeItem": ScreenElementType.TREE,
            "Tab": ScreenElementType.TAB,
            "TabItem": ScreenElementType.TAB,
            "CheckBox": ScreenElementType.CHECKBOX,
            "RadioButton": ScreenElementType.RADIO,
            "ComboBox": ScreenElementType.DROPDOWN,
            "Hyperlink": ScreenElementType.LINK,
            "Image": ScreenElementType.IMAGE,
            "Text": ScreenElementType.TEXT,
            "Document": ScreenElementType.TEXT,
            "Window": ScreenElementType.DIALOG,
            "Dialog": ScreenElementType.DIALOG,
            "Pane": ScreenElementType.UNKNOWN,
            "Group": ScreenElementType.UNKNOWN,
        }

        for key, value in type_mapping.items():
            if key.lower() in control_type.lower() or key.lower() in class_name.lower():
                return value

        return ScreenElementType.UNKNOWN

    def click_element(self, window: UIAWrapper, element: ScreenElement) -> AutomationResult:
        try:
            target = self._find_element_by_properties(window, element)
            if not target:
                return AutomationResult(success=False, error=f"Element not found: {element.id}")

            before_state = {"element_bounds": element.bounds.model_dump()}

            target.click_input()

            time.sleep(0.5)

            after_state = {"clicked": True}

            return AutomationResult(
                success=True,
                data={"action": "click", "element_id": element.id},
                before_state=before_state,
                after_state=after_state,
            )

        except Exception as e:
            return AutomationResult(success=False, error=f"Click failed: {e}")

    def type_text(self, window: UIAWrapper, element: ScreenElement, text: str) -> AutomationResult:
        try:
            target = self._find_element_by_properties(window, element)
            if not target:
                return AutomationResult(success=False, error=f"Element not found: {element.id}")

            before_state = {"element_text": element.text}

            target.set_edit_text(text)

            time.sleep(0.3)

            after_state = {"element_text": text}

            return AutomationResult(
                success=True,
                data={"action": "type", "element_id": element.id, "text": text},
                before_state=before_state,
                after_state=after_state,
            )

        except Exception as e:
            return AutomationResult(success=False, error=f"Type failed: {e}")

    def select_dropdown(self, window: UIAWrapper, element: ScreenElement, value: str) -> AutomationResult:
        try:
            target = self._find_element_by_properties(window, element)
            if not target:
                return AutomationResult(success=False, error=f"Element not found: {element.id}")

            before_state = {"selected": element.text}

            target.select(value)

            time.sleep(0.3)

            after_state = {"selected": value}

            return AutomationResult(
                success=True,
                data={"action": "select", "element_id": element.id, "value": value},
                before_state=before_state,
                after_state=after_state,
            )

        except Exception as e:
            return AutomationResult(success=False, error=f"Select failed: {e}")

    def wait_for_element(self, window: UIAWrapper, element_criteria: Dict[str, Any], timeout_ms: int = 5000) -> Optional[ScreenElement]:
        start_time = time.time()
        timeout = timeout_ms / 1000

        while time.time() - start_time < timeout:
            elements = self.get_screen_elements(window)
            for elem in elements:
                if self._matches_criteria(elem, element_criteria):
                    return elem
            time.sleep(0.2)

        return None

    def _find_element_by_properties(self, window: UIAWrapper, element: ScreenElement) -> Optional[UIAWrapper]:
        try:
            if element.automation_id:
                return window.child_window(auto_id=element.automation_id, control_type=element.control_type)
            if element.name:
                return window.child_window(title=element.name, control_type=element.control_type)
            if element.class_name:
                return window.child_window(class_name=element.class_name, control_type=element.control_type)
        except ElementNotFoundError:
            pass

        elements = self.get_screen_elements(window)
        for elem in elements:
            if self._elements_match(elem, element):
                try:
                    return window.child_window(
                        auto_id=elem.automation_id,
                        control_type=elem.control_type
                    ) if elem.automation_id else window.child_window(
                        title=elem.name,
                        control_type=elem.control_type
                    )
                except ElementNotFoundError:
                    continue

        return None

    def _elements_match(self, e1: ScreenElement, e2: ScreenElement) -> bool:
        if e1.automation_id and e2.automation_id and e1.automation_id == e2.automation_id:
            return True
        if e1.name and e2.name and e1.name == e2.name:
            return True
        if e1.bounds.x == e2.bounds.x and e1.bounds.y == e2.bounds.y:
            return True
        return False

    def _matches_criteria(self, element: ScreenElement, criteria: Dict[str, Any]) -> bool:
        for key, value in criteria.items():
            if key == "text" and element.text != value:
                return False
            if key == "name" and element.name != value:
                return False
            if key == "automation_id" and element.automation_id != value:
                return False
            if key == "type" and element.type != value:
                return False
        return True

    def take_screenshot(self, window: UIAWrapper, save_path: str) -> bool:
        try:
            rect = window.rectangle()
            img = window.capture_as_image()
            img.save(save_path, quality=settings.screenshot_quality)
            return True
        except Exception as e:
            logger.error(f"Screenshot failed: {e}")
            return False

    def get_window_info(self, window: UIAWrapper) -> Dict[str, Any]:
        rect = window.rectangle()
        return {
            "title": window.window_text(),
            "class_name": window.element_info.class_name,
            "process_id": window.element_info.process_id,
            "bounds": {
                "x": rect.left,
                "y": rect.top,
                "width": rect.width(),
                "height": rect.height(),
            },
            "is_visible": window.is_visible(),
            "is_enabled": window.is_enabled(),
        }


class AccessibilityAutomationEngine(UIAutomationEngine):
    def __init__(self):
        super().__init__()
        self.use_uia = True

    def get_enhanced_elements(self, window: UIAWrapper) -> List[ScreenElement]:
        elements = self.get_screen_elements(window)

        for elem in elements:
            try:
                target = self._find_element_by_properties(window, elem)
                if target:
                    patterns = target.get_properties()
                    elem.metadata["patterns"] = list(patterns.keys()) if patterns else []
                    elem.metadata["is_keyboard_focusable"] = target.is_keyboard_focusable()
            except Exception:
                pass

        return elements