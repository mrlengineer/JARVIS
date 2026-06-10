class JarvisVoice {
  constructor() {
    this.micBtn = document.getElementById('micBtn');
    this.voiceStatus = document.getElementById('voiceStatus');
    this.waveformCanvas = document.getElementById('waveformCanvas');
    this.voiceHistory = document.getElementById('voiceHistory');

    this.ttsEnabled = true;
    this.selectedVoice = 'en-US-GuyNeural';

    this.wakeWord = 'jarvis';
    this.wakeState = 'idle';
    this.speechSupported = false;

    this.wakeRecognition = null;
    this.commandRecognition = null;
    this.recognitionActive = false;
    this.restartTimer = null;

    this.init();
    this.loadVoices();
  }

  init() {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      this.speechSupported = true;
    }

    this.micBtn.addEventListener('click', () => this.toggleWakeMode());
    this.initWaveform();

    if (window.jarvisChat) {
      window.jarvisChat.onResponseCallback = () => this.onAIResponseDone();
    }

    this.setupWakeRecognition();
    this.startWakeMode();
  }

  setupWakeRecognition() {
    if (!this.speechSupported) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.wakeRecognition = new SR();
    this.wakeRecognition.continuous = true;
    this.wakeRecognition.interimResults = true;
    this.wakeRecognition.lang = 'en-US';

    this.wakeRecognition.onresult = (event) => {
      let fullText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        fullText += event.results[i][0].transcript;
      }
      if (fullText) this.checkWakeWord(fullText.toLowerCase(), event);
    };

    this.wakeRecognition.onend = () => {
      if (this.wakeState === 'wake_listening' || this.wakeState === 'idle') {
        this.restartTimer = setTimeout(() => this.startWakeRecognition(), 300);
      }
    };

    this.wakeRecognition.onerror = () => {
      if (this.wakeState === 'wake_listening') {
        this.restartTimer = setTimeout(() => this.startWakeRecognition(), 500);
      }
    };
  }

  startWakeMode() {
    if (!this.speechSupported) return;
    this.wakeState = 'wake_listening';
    this.micBtn.classList.add('listening');
    this.voiceStatus.textContent = 'Say "Jarvis"...';
    this.startWaveform();
    this.startWakeRecognition();
  }

  startWakeRecognition() {
    if (!this.wakeRecognition || this.wakeState === 'processing') return;
    try {
      this.wakeRecognition.start();
    } catch (e) {}
  }

  stopWakeRecognition() {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.wakeRecognition) {
      try { this.wakeRecognition.stop(); } catch (e) {}
    }
  }

  checkWakeWord(text, event) {
    if (this.wakeState !== 'wake_listening') return;

    if (text.includes(this.wakeWord)) {
      this.wakeState = 'wake_detected';
      this.stopWakeRecognition();
      this.voiceStatus.textContent = 'Wake word detected!';
      this.addToHistory('[Wake] Jarvis');

      this.speakViaEdge('Yes sir?').then(() => {
        this.wakeState = 'command_listening';
        this.voiceStatus.textContent = 'Listening for command...';
        this.startCommandRecognition();
      });
    }
  }

  startCommandRecognition() {
    if (!this.speechSupported) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.commandRecognition = new SR();
    this.commandRecognition.continuous = false;
    this.commandRecognition.interimResults = true;
    this.commandRecognition.lang = 'en-US';

    this.commandRecognition.onresult = (event) => {
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalText += event.results[i][0].transcript;
        }
      }
      if (finalText) {
        this.handleCommand(finalText);
      }
    };

    this.commandRecognition.onend = () => {
      if (this.wakeState === 'command_listening') {
        this.wakeState = 'wake_listening';
        this.voiceStatus.textContent = 'Say "Jarvis"...';
        this.startWakeRecognition();
      }
    };

    this.commandRecognition.onerror = () => {
      this.wakeState = 'wake_listening';
      this.voiceStatus.textContent = 'Say "Jarvis"...';
      this.startWakeRecognition();
    };

    try {
      this.commandRecognition.start();
    } catch (e) {
      this.wakeState = 'wake_listening';
      this.startWakeRecognition();
    }
  }

  handleCommand(text) {
    this.wakeState = 'processing';
    this.addToHistory(text);
    this.voiceStatus.textContent = `Command: "${text.substring(0, 25)}..."`;

    this.commandRecognition = null;

    if (window.jarvisChat) {
      window.jarvisChat.input.value = text;
      window.jarvisChat.sendMessage();
    }
  }

  onAIResponseDone() {
    if (this.wakeState === 'processing') {
      this.wakeState = 'wake_listening';
      this.voiceStatus.textContent = 'Say "Jarvis"...';
      setTimeout(() => this.startWakeRecognition(), 500);
    }
  }

  toggleWakeMode() {
    if (this.wakeState === 'idle') {
      this.startWakeMode();
      this.micBtn.title = 'Wake word active';
    } else {
      this.wakeState = 'idle';
      this.stopWakeRecognition();
      if (this.commandRecognition) {
        try { this.commandRecognition.stop(); } catch (e) {}
        this.commandRecognition = null;
      }
      this.micBtn.classList.remove('listening');
      this.voiceStatus.textContent = 'Voice off';
      this.stopWaveform();
      this.micBtn.title = 'Click to activate wake word';
    }
  }

  speakViaEdge(text) {
    return new Promise((resolve) => {
      if (!this.ttsEnabled || !text || !window.jarvis || !window.jarvis.speakText) {
        resolve(false);
        return;
      }
      this.voiceStatus.textContent = 'Speaking...';
      window.jarvis.speakText({ text, voice: this.selectedVoice })
        .then((result) => {
          this.voiceStatus.textContent = result.success
            ? (this.wakeState === 'wake_listening' ? 'Say "Jarvis"...' : 'Ready')
            : 'TTS error';
          resolve(result.success);
        })
        .catch(() => {
          resolve(false);
        });
    });
  }

  speak(text) {
    this.speakViaEdge(text);
  }

  addToHistory(transcript) {
    const div = document.createElement('div');
    div.className = 'activity-item';
    div.innerHTML = `
      <span class="activity-icon analyzing"></span>
      <span class="activity-text">${transcript.length > 30 ? transcript.substring(0, 30) + '...' : transcript}</span>
      <span class="activity-time">Now</span>
    `;
    this.voiceHistory.appendChild(div);
    while (this.voiceHistory.children.length > 8) {
      this.voiceHistory.removeChild(this.voiceHistory.firstChild);
    }
  }

  async loadVoices() {
    if (window.jarvis && window.jarvis.getVoices) {
      try {
        const result = await window.jarvis.getVoices();
        if (result.success) this.availableVoices = result.voices;
      } catch (e) {}
    }
  }

  initWaveform() {
    this.waveformCtx = this.waveformCanvas.getContext('2d');
    this.drawIdleWaveform();
  }

  drawIdleWaveform() {
    const canvas = this.waveformCanvas;
    const ctx = this.waveformCtx;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.15)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const y = h / 2 + Math.sin(x * 0.05) * 3;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  startWaveform() {
    if (this.animationId) return;
    const canvas = this.waveformCanvas;
    const ctx = this.waveformCtx;
    const w = canvas.width;
    const h = canvas.height;
    let phase = 0;

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const activeBars = 30 + Math.random() * 20;
      const barWidth = w / activeBars;
      for (let i = 0; i < activeBars; i++) {
        const amp = Math.random() * (h * 0.4) + h * 0.05;
        const x = i * (barWidth + 1);
        ctx.fillStyle = `rgba(0, 212, 255, ${0.2 + Math.random() * 0.5})`;
        ctx.fillRect(x, h / 2 - amp / 2, barWidth - 1, amp);
      }
      ctx.strokeStyle = 'rgba(0, 212, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const y = h / 2 + Math.sin(x * 0.08 + phase) * (5 + Math.random() * 8);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      phase += 0.1;
      this.animationId = requestAnimationFrame(draw);
    };
    draw();
  }

  stopWaveform() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    this.drawIdleWaveform();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.jarvisVoice = new JarvisVoice();
});
