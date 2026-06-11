class ViernesVoice {
  constructor() {
    this.micBtn = document.getElementById('micBtn');
    this.voiceStatus = document.getElementById('voiceStatus');
    this.waveformCanvas = document.getElementById('waveformCanvas');
    this.voiceHistory = document.getElementById('voiceHistory');

    this.ttsEnabled = true;
    this.selectedVoice = 'en-US-GuyNeural';

    this.wakeState = 'idle';

    this.micStream = null;
    this.audioContext = null;
    this.processor = null;
    this.pcmBuffer = [];
    this.overlapBuffer = [];
    this.captureInterval = null;

    this.init();
    this.loadVoices();
    this.setupEventBridge();
  }

  init() {
    this.micBtn.addEventListener('click', () => this.toggleWakeMode());
    this.initWaveform();

    if (window.viernesChat) {
      window.viernesChat.onResponseCallback = (text) => this.onAIResponseDone(text);
    }

    const savedVoice = localStorage.getItem('viernes_voice');
    if (savedVoice) this.selectedVoice = savedVoice;

    document.addEventListener('viernes-setup-complete', () => {
      this.startWakeMode();
    });
  }

  setupEventBridge() {
    if (window.viernes && window.viernes.onVoiceEvent) {
      window.viernes.onVoiceEvent((msg) => {
        switch (msg.type) {
          case 'ready':
            this.voiceStatus.textContent = 'Di "Viernes"...';
            break;
          case 'heard':
            if (window.viernesChat) {
              window.viernesChat.addLogEntry('VOICE heard: "' + msg.text + '"');
            }
            break;
          case 'wake':
            this.onWakeDetected();
            break;
          case 'command':
            this.onCommandReceived(msg.text);
            break;
          case 'silence':
            break;
          case 'error':
            if (window.viernesChat) {
              window.viernesChat.addLogEntry('VOICE Error: ' + msg.text);
            }
            break;
          case 'stopped':
            this.voiceStatus.textContent = 'Voz desactivada';
            break;
        }
      });
    }
  }

  async startCapture() {
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: { ideal: 16000 },
          channelCount: { ideal: 1 },
          echoCancellation: false,
          noiseSuppression: false,
        },
      });

      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
      this.audioSampleRate = this.audioContext.sampleRate;
      const source = this.audioContext.createMediaStreamSource(this.micStream);
      const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      this.pcmBuffer = [];
      this.overlapBuffer = [];

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        for (let i = 0; i < input.length; i++) {
          this.pcmBuffer.push(Math.max(-32768, Math.min(32767, Math.floor(input[i] * 32768))));
        }
      };

      source.connect(processor);
      processor.connect(this.audioContext.destination);
      this.processor = processor;

      this.captureInterval = setInterval(() => {
        if (this.wakeState === 'idle') return;
        if (this.pcmBuffer.length === 0) return;
        const newSamples = this.pcmBuffer.splice(0);
        const overlapLen = Math.min(this.overlapBuffer.length, this.audioSampleRate);
        const samples = this.overlapBuffer.slice(-overlapLen).concat(newSamples);
        this.overlapBuffer = newSamples;
        this.sendPCMForTranscription(samples, this.audioSampleRate);
      }, 3000);

      this.voiceStatus.textContent = 'Di "Viernes"...';
    } catch (e) {
      if (window.viernesChat) {
        window.viernesChat.addLogEntry('VOICE: Mic error - ' + e.message);
      }
      this.voiceStatus.textContent = 'Error de micrófono';
      this.stopWakeMode();
    }
  }

  sendPCMForTranscription(samples, sampleRate) {
    try {
      const wav = this.encodeWAV(samples, sampleRate);
      const b64 = this.arrayBufferToBase64(wav);
      if (window.viernes && window.viernes.sendVoiceAudio) {
        window.viernes.sendVoiceAudio({ audio: b64, mime: 'audio/wav' });
      }
    } catch (e) {
      if (window.viernesChat) {
        window.viernesChat.addLogEntry('VOICE: PCM error - ' + e.message);
      }
    }
  }

  encodeWAV(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const w = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    w(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    w(8, 'WAVE');
    w(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    w(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      view.setInt16(44 + i * 2, samples[i], true);
    }
    return buffer;
  }

  arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const CHUNK = 4096;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      chunks.push(String.fromCharCode(...bytes.slice(i, Math.min(i + CHUNK, bytes.length))));
    }
    return btoa(chunks.join(''));
  }

  stopCapture() {
    if (this.captureInterval) {
      clearInterval(this.captureInterval);
      this.captureInterval = null;
    }
    if (this.processor) {
      try { this.processor.disconnect(); } catch (e) {}
      this.processor = null;
    }
    if (this.audioContext) {
      try { this.audioContext.close(); } catch (e) {}
      this.audioContext = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.pcmBuffer = [];
    this.overlapBuffer = [];
  }

  startWakeMode() {
    if (this.wakeState !== 'idle') return;
    if (window.viernesChat) {
      window.viernesChat.addLogEntry('VOICE: startWakeMode() called');
    }
    try {
      const overlay = document.getElementById('setupOverlay');
      if (!overlay || !overlay.classList.contains('hidden')) {
        if (window.viernesChat) {
          window.viernesChat.addLogEntry('VOICE: blocked - overlay not hidden');
        }
        return;
      }
      this.wakeState = 'wake_listening';
      this.micBtn.classList.add('listening');
      this.voiceStatus.textContent = 'Iniciando...';
      this.startWaveform();

      if (window.viernes && window.viernes.startVoiceListener) {
        window.viernes.startVoiceListener().catch(() => {});
      }
      this.startCapture();
    } catch (e) {
      if (window.viernesChat) {
        window.viernesChat.addLogEntry('VOICE: startWakeMode error - ' + e.message);
      }
      this.wakeState = 'idle';
    }
  }

  stopWakeMode() {
    this.wakeState = 'idle';
    this.micBtn.classList.remove('listening');
    this.voiceStatus.textContent = 'Voz desactivada';
    this.stopWaveform();
    this.stopCapture();

    if (window.viernes && window.viernes.stopVoiceListener) {
      window.viernes.stopVoiceListener();
    }
  }

  toggleWakeMode() {
    if (this.wakeState === 'idle') {
      this.startWakeMode();
      this.micBtn.title = 'Escuchando activa';
    } else {
      this.stopWakeMode();
      this.micBtn.title = 'Activar escucha por voz';
    }
  }

  onWakeDetected() {
    if (this.wakeState !== 'wake_listening') return;
    this.wakeState = 'wake_detected';
    this.voiceStatus.textContent = 'Viernes!';
    this.addToHistory('[Wake] Viernes');
    this.voiceStatus.textContent = 'Escuchando...';
    this.speakViaEdge('¿Dime, señor?');
  }

  onCommandReceived(text) {
    if (this.wakeState === 'idle') return;
    this.wakeState = 'processing';
    this.voiceStatus.textContent = 'Comando recibido';
    this.addToHistory(text);

    if (window.viernesChat) {
      window.viernesChat.input.value = text;
      window.viernesChat.addLogEntry('VOICE: "' + text + '"');
      window.viernesChat.sendMessage();
    }
  }

  onAIResponseDone(text) {
    if (this.wakeState !== 'processing') return;
    this.wakeState = 'wake_listening';
    this.voiceStatus.textContent = 'Di "Viernes"...';
    if (text && this.ttsEnabled) {
      const short = text.length > 300 ? text.substring(0, text.lastIndexOf('.', 300) + 1) : text;
      this.speakViaEdge(short);
    }
  }

  speakViaEdge(text) {
    return new Promise((resolve) => {
      if (!this.ttsEnabled || !text) { resolve(false); return; }
      if (window.viernes && window.viernes.speakText) {
        window.viernes.speakText({ text, voice: this.selectedVoice })
          .then((r) => resolve(r && r.success))
          .catch(() => resolve(false));
      } else {
        resolve(false);
      }
    });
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
    if (window.viernes && window.viernes.getVoices) {
      try {
        const result = await window.viernes.getVoices();
        if (result.success) this.availableVoices = result.voices;
      } catch (e) {}
    }
  }

  initWaveform() {
    this.waveformCtx = this.waveformCanvas.getContext('2d');
    this.drawIdleWaveform();
  }

  drawIdleWaveform() {
    const c = this.waveformCanvas;
    const ctx = this.waveformCtx;
    const w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.15)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const y = h / 2 + Math.sin(x * 0.05) * 3;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  startWaveform() {
    if (this.animationId) return;
    const c = this.waveformCanvas;
    const ctx = this.waveformCtx;
    const w = c.width, h = c.height;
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
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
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
  window.viernesVoice = new ViernesVoice();
});
