import logging
from typing import List, Optional, Dict, Any
from dataclasses import dataclass
import io

import cv2
import numpy as np
import pytesseract
from PIL import Image, ImageGrab
import pyautogui

from ..models import ScreenElement, ScreenElementType, BoundingBox, ScreenAnalysis
from ..config import settings

logger = logging.getLogger(__name__)


@dataclass
class OCRResult:
    text: str
    confidence: float
    bounding_box: BoundingBox
    words: List[Dict[str, Any]]


class OCREngine:
    def __init__(self):
        self.enabled = settings.ocr_enabled
        self.language = settings.ocr_language
        self._verify_tesseract()

    def _verify_tesseract(self):
        try:
            version = pytesseract.get_tesseract_version()
            logger.info(f"Tesseract version: {version}")
        except Exception as e:
            logger.warning(f"Tesseract not available: {e}")
            self.enabled = False

    def extract_text(self, image: Image.Image) -> List[OCRResult]:
        if not self.enabled:
            return []

        try:
            data = pytesseract.image_to_data(
                image,
                lang=self.language,
                output_type=pytesseract.Output.DICT
            )

            results = []
            n_boxes = len(data['text'])

            for i in range(n_boxes):
                text = data['text'][i].strip()
                if not text:
                    continue

                conf = float(data['conf'][i])
                if conf < 30:
                    continue

                x, y, w, h = data['left'][i], data['top'][i], data['width'][i], data['height'][i]

                results.append(OCRResult(
                    text=text,
                    confidence=conf / 100.0,
                    bounding_box=BoundingBox(x=x, y=y, width=w, height=h),
                    words=[{"text": text, "confidence": conf / 100.0, "bbox": (x, y, w, h)}]
                ))

            return results

        except Exception as e:
            logger.error(f"OCR extraction failed: {e}")
            return []

    def extract_text_from_region(self, image: Image.Image, region: BoundingBox) -> List[OCRResult]:
        cropped = image.crop((region.x, region.y, region.x + region.width, region.y + region.height))
        return self.extract_text(cropped)

    def find_text(self, image: Image.Image, search_text: str) -> List[OCRResult]:
        results = self.extract_text(image)
        matches = []
        search_lower = search_text.lower()

        for result in results:
            if search_lower in result.text.lower():
                matches.append(result)

        return matches


class ComputerVisionEngine:
    def __init__(self):
        self.enabled = settings.cv_enabled

    def find_template(self, screenshot: Image.Image, template: Image.Image, threshold: float = 0.8) -> List[BoundingBox]:
        if not self.enabled:
            return []

        try:
            screenshot_cv = cv2.cvtColor(np.array(screenshot), cv2.COLOR_RGB2BGR)
            template_cv = cv2.cvtColor(np.array(template), cv2.COLOR_RGB2BGR)

            result = cv2.matchTemplate(screenshot_cv, template_cv, cv2.TM_CCOEFF_NORMED)
            locations = np.where(result >= threshold)

            boxes = []
            h, w = template_cv.shape[:2]
            for pt in zip(*locations[::-1]):
                boxes.append(BoundingBox(x=int(pt[0]), y=int(pt[1]), width=w, height=h))

            return boxes

        except Exception as e:
            logger.error(f"Template matching failed: {e}")
            return []

    def detect_buttons(self, screenshot: Image.Image) -> List[ScreenElement]:
        if not self.enabled:
            return []

        try:
            gray = cv2.cvtColor(np.array(screenshot), cv2.COLOR_RGB2GRAY)
            edges = cv2.Canny(gray, 50, 150)
            contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

            buttons = []
            for contour in contours:
                x, y, w, h = cv2.boundingRect(contour)
                area = cv2.contourArea(contour)

                if 500 < area < 50000 and 0.3 < w/h < 3:
                    buttons.append(ScreenElement(
                        type=ScreenElementType.BUTTON,
                        bounds=BoundingBox(x=x, y=y, width=w, height=h),
                        confidence=0.7,
                        detection_method="computer_vision",
                    ))

            return buttons

        except Exception as e:
            logger.error(f"Button detection failed: {e}")
            return []

    def detect_tables(self, screenshot: Image.Image) -> List[ScreenElement]:
        if not self.enabled:
            return []

        try:
            gray = cv2.cvtColor(np.array(screenshot), cv2.COLOR_RGB2GRAY)
            edges = cv2.Canny(gray, 50, 150)
            lines = cv2.HoughLinesP(edges, 1, np.pi/180, threshold=100, minLineLength=100, maxLineGap=10)

            tables = []
            if lines is not None:
                horizontal = []
                vertical = []
                for line in lines:
                    x1, y1, x2, y2 = line[0]
                    if abs(y2 - y1) < 10:
                        horizontal.append((x1, y1, x2, y2))
                    elif abs(x2 - x1) < 10:
                        vertical.append((x1, y1, x2, y2))

                if len(horizontal) > 2 and len(vertical) > 2:
                    xs = [x for line in vertical for x in (line[0], line[2])]
                    ys = [y for line in horizontal for y in (line[1], line[3])]
                    x_min, x_max = min(xs), max(xs)
                    y_min, y_max = min(ys), max(ys)

                    tables.append(ScreenElement(
                        type=ScreenElementType.TABLE,
                        bounds=BoundingBox(x=x_min, y=y_min, width=x_max-x_min, height=y_max-y_min),
                        confidence=0.8,
                        detection_method="computer_vision",
                    ))

            return tables

        except Exception as e:
            logger.error(f"Table detection failed: {e}")
            return []


class ScreenUnderstandingEngine:
    def __init__(self):
        self.ocr = OCREngine()
        self.cv = ComputerVisionEngine()

    def analyze_screen(self, screenshot: Image.Image, window_title: str, app_name: str) -> ScreenAnalysis:
        import time
        start_time = time.time()

        bounds = BoundingBox(x=0, y=0, width=screenshot.width, height=screenshot.height)
        elements: List[ScreenElement] = []
        text_content = ""
        ocr_confidence = 0.0

        if self.ocr.enabled:
            ocr_results = self.ocr.extract_text(screenshot)
            for result in ocr_results:
                elements.append(ScreenElement(
                    type=ScreenElementType.TEXT,
                    bounds=result.bounding_box,
                    text=result.text,
                    confidence=result.confidence,
                    detection_method="ocr",
                ))
                text_content += result.text + " "
                ocr_confidence += result.confidence

            if ocr_results:
                ocr_confidence /= len(ocr_results)

        if self.cv.enabled:
            cv_buttons = self.cv.detect_buttons(screenshot)
            elements.extend(cv_buttons)

            cv_tables = self.cv.detect_tables(screenshot)
            elements.extend(cv_tables)

        analysis_duration = int((time.time() - start_time) * 1000)

        return ScreenAnalysis(
            screenshot_id=f"scr_{int(time.time() * 1000)}",
            application_name=app_name,
            window_title=window_title,
            bounds=bounds,
            elements=elements,
            text_content=text_content.strip(),
            ocr_confidence=ocr_confidence,
            analysis_duration_ms=analysis_duration,
            method="ocr" if self.ocr.enabled and not self.cv.enabled else "hybrid" if self.ocr.enabled and self.cv.enabled else "computer_vision",
        )

    def find_element_by_text(self, screenshot: Image.Image, search_text: str) -> List[ScreenElement]:
        ocr_results = self.ocr.find_text(screenshot, search_text)
        return [
            ScreenElement(
                type=ScreenElementType.TEXT,
                bounds=r.bounding_box,
                text=r.text,
                confidence=r.confidence,
                detection_method="ocr",
            )
            for r in ocr_results
        ]

    def verify_element_state(self, screenshot: Image.Image, expected_element: ScreenElement) -> Dict[str, Any]:
        if expected_element.detection_method == "ocr":
            matches = self.find_element_by_text(screenshot, expected_element.text or "")
            return {
                "verified": len(matches) > 0,
                "matches": len(matches),
                "evidence": f"Found {len(matches)} OCR matches for '{expected_element.text}'"
            }

        return {"verified": False, "evidence": "Verification method not supported"}


def capture_screenshot(region: Optional[BoundingBox] = None) -> Image.Image:
    if region:
        return ImageGrab.grab(bbox=(region.x, region.y, region.x + region.width, region.y + region.height))
    return ImageGrab.grab()


def save_screenshot(image: Image.Image, path: str, quality: int = 85) -> bool:
    try:
        image.save(path, "JPEG", quality=quality, optimize=True)
        return True
    except Exception as e:
        logger.error(f"Failed to save screenshot: {e}")
        return False