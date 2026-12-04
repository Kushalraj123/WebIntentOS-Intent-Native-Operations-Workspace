# WebIntentOS Local Agent

Windows Desktop Automation Agent for WebIntentOS platform.

## Features

- **UI Automation**: Windows UI Automation (UIA) via pywinauto
- **Accessibility Automation**: MSAA/UIA accessibility interfaces
- **OCR**: Tesseract OCR for text extraction
- **Computer Vision**: OpenCV for template matching and element detection
- **Screen Understanding**: Hybrid accessibility + OCR + CV analysis
- **Secure Communication**: WebSocket + HTTPS with API key authentication
- **Task Execution**: Sandboxed automation task execution with verification

## Installation

```bash
cd local-agent
pip install -e .
```

## Configuration

Copy `.env.example` to `.env` and configure:

```env
AGENT_ID=AGENT-XXXXXXXX
DEVICE_ID=DEVICE-XXXXXXXX
DEVICE_NAME=Workstation-01
BACKEND_URL=http://localhost:5000
BACKEND_WS_URL=ws://localhost:5000
API_KEY=your-api-key
OCR_ENABLED=true
CV_ENABLED=false
```

## Running

```bash
python -m src.main
```

Or install and run as a package:

```bash
pip install -e .
webintentos-agent
```

## Building Executable

```bash
pip install pyinstaller
pyinstaller --onefile --name webintentos-agent src/main.py
```

## Architecture

```
src/
├── main.py                 # Entry point
├── config.py               # Configuration management
├── models.py               # Pydantic data models
├── automation/
│   └── ui_automation.py    # UIA/Accessibility automation
├── screen_understanding/
│   └── ocr_engine.py       # OCR + Computer Vision
└── communication/
    └── backend_client.py   # Backend communication (HTTP + WebSocket)
```

## Supported Automation Actions

- `ui.click` - Click UI element
- `ui.type` - Type text into element
- `ui.select` - Select dropdown value
- `ui.wait` - Wait for element
- `ui.screenshot` - Capture screenshot
- `ui.analyze` - Analyze screen with accessibility + OCR + CV
- `ocr.extract` - Extract all text via OCR
- `ocr.find_text` - Find specific text via OCR
- `app.launch` - Launch application
- `app.close` - Close application
- `app.get_state` - Get application state

## Security

- All communication encrypted via HTTPS/WSS
- API key authentication
- No arbitrary code execution - only predefined actions
- Sandboxed task execution
- Encrypted credential storage

## Requirements

- Windows 10/11
- Python 3.10+
- Tesseract OCR (for OCR features)
- Visual C++ Redistributable (for OpenCV)