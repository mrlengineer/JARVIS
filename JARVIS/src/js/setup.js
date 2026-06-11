class ViernesSetup {
  constructor() {
    this.overlay = document.getElementById('setupOverlay');
    this.micSelect = document.getElementById('micSelect');
    this.voiceSelect = document.getElementById('voiceSelect');
    this.testMicBtn = document.getElementById('testMicBtn');
    this.testVoiceBtn = document.getElementById('testVoiceBtn');
    this.applyBtn = document.getElementById('applyBtn');
    this.statusEl = document.getElementById('setupStatus');
    this.micLevelFill = document.getElementById('micLevelFill');
    this.micLevelDb = document.getElementById('micLevelDb');

    this.mediaRecorder = null;
    this.audioContext = null;
    this.analyserNode = null;
    this.micStream = null;
    this.levelInterval = null;
    this.isTestingMic = false;

    this.savedMic = localStorage.getItem('viernes_mic_id') || '';
    this.savedVoice = localStorage.getItem('viernes_voice') || 'en-US-GuyNeural';

    this.init();
  }

  async init() {
    this.testMicBtn.addEventListener('click', () => this.toggleMicTest());
    this.testVoiceBtn.addEventListener('click', () => this.testVoice());
    this.applyBtn.addEventListener('click', () => this.applyAndSave());

    this.setStatus('Loading audio devices...', '');
    await this.loadDevices();

    if (this.savedMic) {
      this.setStatus(`Previous mic saved. Test or Apply to continue.`, 'success');
    } else {
      this.setStatus('Select your microphone and run a test.', '');
    }
  }

  async loadDevices() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter(d => d.kind === 'audioinput');

      this.micSelect.innerHTML = '';
      if (audioInputs.length === 0) {
        this.micSelect.innerHTML = '<option value="">No microphones found</option>';
        this.setStatus('No microphone detected. Connect one and refresh.', 'error');
        return;
      }

      audioInputs.forEach((device, i) => {
        const opt = document.createElement('option');
        opt.value = device.deviceId;
        opt.textContent = device.label || `Microphone ${i + 1}`;
        this.micSelect.appendChild(opt);
      });

      const savedIndex = audioInputs.findIndex(d => d.deviceId === this.savedMic);
      if (savedIndex >= 0) this.micSelect.selectedIndex = savedIndex;

      if (this.savedVoice) {
        const voiceOpt = Array.from(this.voiceSelect.options).find(o => o.value === this.savedVoice);
        if (voiceOpt) this.voiceSelect.value = this.savedVoice;
      }

      this.setStatus(`Found ${audioInputs.length} microphone(s). Select one and test.`, 'success');
    } catch (e) {
      this.micSelect.innerHTML = '<option value="">Permission required</option>';
      this.setStatus('Microphone access denied. Allow permission and try again.', 'error');

      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
        await this.loadDevices();
      } catch (permErr) {
        this.setStatus('Cannot access microphone. Check system permissions.', 'error');
      }
    }
  }

  async toggleMicTest() {
    if (this.isTestingMic) {
      this.stopMicTest();
      return;
    }

    const deviceId = this.micSelect.value;
    if (!deviceId) {
      this.setStatus('Select a microphone first.', 'error');
      return;
    }

    try {
      const constraints = { audio: { deviceId: deviceId ? { exact: deviceId } : undefined } };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      this.micStream = stream;
      this.isTestingMic = true;
      this.testMicBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14"><rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/></svg>
        Stop
      `;
      this.testMicBtn.classList.add('listening');

      this.startLevelMonitor(stream);

      const chunks = [];
      const recorder = new MediaRecorder(stream);
      this.mediaRecorder = recorder;
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      recorder.onstop = () => {
        if (chunks.length === 0) {
          this.setStatus('No audio recorded. Speak louder?', 'error');
          return;
        }
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => {
          URL.revokeObjectURL(url);
          this.setStatus('Playback finished. Mic working correctly.', 'success');
        };
        audio.play();
        this.setStatus('Playing back your voice...', '');
      };

      recorder.start();
      this.setStatus('Recording for 1 second... Speak now!', 'success');

      setTimeout(() => {
        if (this.isTestingMic) this.stopMicTest();
      }, 1000);

    } catch (e) {
      this.setStatus('Mic test failed: ' + e.message, 'error');
    }
  }

  stopMicTest() {
    this.isTestingMic = false;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try { this.mediaRecorder.stop(); } catch (e) {}
    }
    this.stopLevelMonitor();
    if (this.micStream) {
      this.micStream.getTracks().forEach(t => t.stop());
      this.micStream = null;
    }
    this.testMicBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="14" height="14"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="10 8 16 12 10 16" fill="currentColor"/></svg>
      Test Mic
    `;
    this.testMicBtn.classList.remove('listening');
  }

  startLevelMonitor(stream) {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const source = this.audioContext.createMediaStreamSource(stream);
    const analyser = this.audioContext.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    this.analyserNode = analyser;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    this.levelInterval = setInterval(() => {
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      const avg = sum / dataArray.length;
      const percent = Math.min(100, avg * 1.5);
      const db = Math.round(20 * Math.log10(avg / 128 + 0.01));

      this.micLevelFill.style.width = percent + '%';
      this.micLevelDb.textContent = db + ' dB';
    }, 50);
  }

  stopLevelMonitor() {
    if (this.levelInterval) {
      clearInterval(this.levelInterval);
      this.levelInterval = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.micLevelFill.style.width = '0%';
    this.micLevelDb.textContent = '0 dB';
  }

  async testVoice() {
    const voice = this.voiceSelect.value;
    this.testVoiceBtn.disabled = true;
    this.testVoiceBtn.textContent = 'Speaking...';
    this.setStatus('Testing voice output...', '');

    const text = 'Hello sir. I am J. A. R. V. I. S., your Joint Autonomous Reasoning and Virtual Intelligence System. All systems are ready.';

    if (window.viernes && window.viernes.speakText) {
      try {
        const result = await window.viernes.speakText({ text, voice });
        if (result && result.success) {
          this.setStatus('Voice test successful. You should have heard V.I.E.R.N.E.S.', 'success');
        } else {
          this.setStatus('Voice test failed. Check speakers.', 'error');
        }
      } catch (e) {
        this.setStatus('Voice test error.', 'error');
      }
    } else {
      this.browserTTSFallback(text);
      this.setStatus('Voice test played via browser.', '');
    }

    this.testVoiceBtn.disabled = false;
    this.testVoiceBtn.innerHTML = `
      <svg viewBox="0 0 24 24" width="14" height="14"><polygon points="5 3 19 12 5 21" fill="currentColor"/></svg>
      Test Voice
    `;
  }

  browserTTSFallback(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.85;
    u.pitch = 0.7;
    u.lang = 'en-US';
    window.speechSynthesis.speak(u);
  }

  applyAndSave() {
    const micId = this.micSelect.value;
    const voice = this.voiceSelect.value;

    if (!micId) {
      this.setStatus('Select a microphone before continuing.', 'error');
      return;
    }

    localStorage.setItem('viernes_mic_id', micId);
    localStorage.setItem('viernes_voice', voice);

    if (window.viernesVoice) {
      window.viernesVoice.selectedVoice = voice;
    }

    this.setStatus('Settings saved! Starting V.I.E.R.N.E.S....', 'success');

    setTimeout(() => {
      this.hideSetup();
    }, 800);
  }

  hideSetup() {
    this.overlay.classList.add('hidden');

    const event = new CustomEvent('viernes-setup-complete');
    document.dispatchEvent(event);
  }

  setStatus(msg, type) {
    this.statusEl.textContent = msg;
    this.statusEl.className = 'setup-status';
    if (type) this.statusEl.classList.add(type);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.viernesSetup = new ViernesSetup();
});
