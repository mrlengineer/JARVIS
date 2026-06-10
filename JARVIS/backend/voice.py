import json
import threading

try:
    import speech_recognition as sr
    import pyttsx3

    SPEECH_AVAILABLE = True
except ImportError:
    SPEECH_AVAILABLE = False


class VoiceEngine:
    def __init__(self):
        self.recognizer = None
        self.synthesizer = None
        self._init_engine()

    def _init_engine(self):
        if not SPEECH_AVAILABLE:
            return

        try:
            self.recognizer = sr.Recognizer()
            self.recognizer.energy_threshold = 300
            self.recognizer.dynamic_energy_threshold = True

            self.synthesizer = pyttsx3.init()
            self.synthesizer.setProperty("rate", 180)
            self.synthesizer.setProperty("volume", 0.9)

            voices = self.synthesizer.getProperty("voices")
            for voice in voices:
                if "male" in voice.name.lower() or "david" in voice.name.lower():
                    self.synthesizer.setProperty("voice", voice.id)
                    break
        except Exception as e:
            print(f"Voice engine init warning: {e}")

    def listen(self, timeout: int = 5) -> str:
        if not SPEECH_AVAILABLE or not self.recognizer:
            return ""

        try:
            with sr.Microphone() as source:
                self.recognizer.adjust_for_ambient_noise(source, duration=0.5)
                audio = self.recognizer.listen(source, timeout=timeout, phrase_time_limit=10)

            text = self.recognizer.recognize_google(audio)
            return text
        except sr.WaitTimeoutError:
            return ""
        except sr.UnknownValueError:
            return ""
        except sr.RequestError:
            return ""
        except Exception:
            return ""

    def speak(self, text: str):
        if not SPEECH_AVAILABLE or not self.synthesizer:
            return

        def _speak():
            try:
                self.synthesizer.say(text)
                self.synthesizer.runAndWait()
            except Exception:
                pass

        threading.Thread(target=_speak, daemon=True).start()

    def is_available(self) -> bool:
        return SPEECH_AVAILABLE
