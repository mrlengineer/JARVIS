#!/usr/bin/env python3
import json
import sys
import time
import threading

from ai_engine import AIEngine
from system_monitor import SystemMonitor

try:
    from voice import VoiceEngine

    VOICE_AVAILABLE = True
except ImportError:
    VOICE_AVAILABLE = False


class ViernesBackend:
    def __init__(self):
        self.ai = AIEngine()
        self.monitor = SystemMonitor()
        self.voice = VoiceEngine() if VOICE_AVAILABLE else None
        self.running = True
        self._log("V.I.E.R.N.E.S. backend initialized")

    def _log(self, message: str):
        self._send({"type": "log", "content": f"PY: {message}"})

    def _send(self, data: dict):
        try:
            sys.stdout.write(json.dumps(data) + "\n")
            sys.stdout.flush()
        except Exception:
            pass

    def _process_command(self, command: dict):
        cmd_type = command.get("type", "")
        payload = command.get("payload", {})

        if cmd_type == "chat":
            text = payload.get("text", "")
            if text:
                response = self.ai.process(text)
                self._send(response)

        elif cmd_type == "system_report":
            report = self.monitor.get_full_report()
            self._send(report)

        elif cmd_type == "voice_command":
            if self.voice:
                text = self.voice.listen(timeout=5)
                if text:
                    self._send({"type": "voice_result", "content": text})
                    response = self.ai.process(text)
                    self._send(response)
                    self.voice.speak(response["content"])
                else:
                    self._send({"type": "voice_result", "content": ""})
            else:
                self._send({"type": "error", "content": "Voice engine not available"})

        elif cmd_type == "speak":
            text = payload.get("text", "")
            if self.voice and text:
                self.voice.speak(text)
            self._send({"type": "log", "content": f"TTS: {text[:50]}..."})

        elif cmd_type == "context":
            summary = self.ai.get_context_summary()
            self._send({"type": "context", "content": summary})

        elif cmd_type == "ping":
            self._send({"type": "pong", "content": "alive"})

        else:
            self._send(
                {
                    "type": "error",
                    "content": f"Unknown command type: {cmd_type}",
                }
            )

    def run(self):
        self._log("Backend ready, awaiting commands")

        while self.running:
            try:
                line = sys.stdin.readline()
                if not line:
                    break

                line = line.strip()
                if not line:
                    continue

                try:
                    command = json.loads(line)
                    self._process_command(command)
                except json.JSONDecodeError:
                    self._send({"type": "error", "content": "Invalid JSON"})

            except EOFError:
                break
            except Exception as e:
                self._send({"type": "error", "content": str(e)})

    def shutdown(self):
        self.running = False
        self._log("Backend shutting down")


if __name__ == "__main__":
    backend = ViernesBackend()
    try:
        backend.run()
    except KeyboardInterrupt:
        backend.shutdown()
