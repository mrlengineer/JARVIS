#!/usr/bin/env python3
import json
import sys
import base64
import os
import tempfile
from faster_whisper import WhisperModel

MODEL_SIZE = "base"
WAKE_PHRASE = "viernes"


def main():
    model = WhisperModel(MODEL_SIZE, device="cpu", compute_type="int8")
    awaiting_command = False

    sys.stdout.write(json.dumps({"type": "ready"}) + "\n")
    sys.stdout.flush()

    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            data = json.loads(line.strip())
        except json.JSONDecodeError:
            continue

        cmd = data.get("cmd", "")
        if cmd == "stop":
            break

        if cmd == "transcribe":
            audio_b64 = data.get("audio", "")
            mime = data.get("mime", "")
            if not audio_b64:
                sys.stdout.write(
                    json.dumps({"type": "error", "text": "No audio"}) + "\n"
                )
                sys.stdout.flush()
                continue

            raw = base64.b64decode(audio_b64)
            suffix = ".wav"
            if mime and "webm" in mime:
                suffix = ".webm"

            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
                f.write(raw)
                tmp_path = f.name

            try:
                segments, info = model.transcribe(tmp_path, beam_size=5, language="es")
                text = " ".join(seg.text for seg in segments).strip()
            except Exception as e:
                text = ""
                sys.stderr.write(f"Transcribe error: {e}\n")
                sys.stderr.flush()
            finally:
                try:
                    os.unlink(tmp_path)
                except Exception:
                    pass

            if text:
                text_lower = text.lower()
                if awaiting_command:
                    awaiting_command = False
                    sys.stdout.write(
                        json.dumps({"type": "command", "text": text}) + "\n"
                    )
                    sys.stdout.flush()
                    continue

                if WAKE_PHRASE in text_lower:
                    idx = text_lower.index(WAKE_PHRASE)
                    after = (
                        text[idx + len(WAKE_PHRASE) :]
                        .strip()
                        .lstrip(" ,.!?:;-")
                    )
                    if after:
                        sys.stdout.write(
                            json.dumps({"type": "command", "text": after})
                            + "\n"
                        )
                    else:
                        sys.stdout.write(
                            json.dumps({"type": "wake", "text": text})
                            + "\n"
                        )
                        awaiting_command = True
                else:
                    sys.stdout.write(
                        json.dumps({"type": "heard", "text": text})
                        + "\n"
                    )
            else:
                sys.stdout.write(
                    json.dumps({"type": "silence", "text": ""}) + "\n"
                )
            sys.stdout.flush()

        elif cmd == "reset_wake":
            awaiting_command = False


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
