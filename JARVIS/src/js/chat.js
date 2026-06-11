class ViernesChat {
  constructor() {
    this.input = document.getElementById('chatInput');
    this.sendBtn = document.getElementById('sendBtn');
    this.messagesEl = document.getElementById('chatMessages');
    this.logEl = document.getElementById('statusLog');
    this.newChatBtn = document.getElementById('newChatBtn');

    this.messages = [];
    this.isProcessing = false;
    this.isFirstMessage = true;
    this.abortController = null;
    this.onResponseCallback = null;

    this.init();
  }

  init() {
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    this.sendBtn.addEventListener('click', () => this.sendMessage());

    document.querySelectorAll('.quick-cmd').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.input.value = btn.dataset.cmd;
        this.sendMessage();
      });
    });

    this.newChatBtn.addEventListener('click', () => this.newConversation());
  }

  async sendMessage() {
    const text = this.input.value.trim();
    if (!text || this.isProcessing) return;

    this.addMessage(text, 'user');
    this.input.value = '';
    this.isProcessing = true;

    this.showTyping();

    if (window.viernes && window.viernes.opencodeRun) {
      await this.callOpenCode(text);
    } else {
      this.fallbackResponse(text);
    }

    this.isProcessing = false;
  }

  async callOpenCode(text) {
    this.addLogEntry('OC: Querying OpenCode AI engine...');

    try {
      const result = await window.viernes.opencodeRun({
        message: text,
        isFirst: this.isFirstMessage,
        history: this.messages.slice(-10),
      });

      this.removeTyping();
      this.isFirstMessage = false;

      if (result.success && result.output) {
        const response = result.output;
        this.addMessage(response, 'ai');
        this.addLogEntry('OC: Response received');

        this.updateActivity(`Processed: ${text.substring(0, 30)}...`);

        if (aiCore) aiCore.setActivity(0.5);

        if (this.onResponseCallback) this.onResponseCallback(response);
      } else {
        const errorMsg = result.error || 'No response from AI engine';
        this.addLogEntry(`OC Error: ${errorMsg}`);
        this.fallbackResponse(text);
      }
    } catch (e) {
      this.removeTyping();
      this.addLogEntry(`OC Error: ${e.message}`);
      this.fallbackResponse(text);
    }
  }

  fallbackResponse(text) {
    this.removeTyping();
    const lower = text.toLowerCase();

    let response = '';
    if (lower.includes('hello') || lower.includes('hi')) {
      response = 'Good evening, sir. How may I assist you today?';
    } else if (lower.includes('status') || lower.includes('system')) {
      response = 'All systems operational. Neural core synchronized.';
    } else if (lower.includes('who are you')) {
      response = 'I am V.I.E.R.N.E.S. — Virtual Intelligent Execution, Reasoning, Networking & Enhancement System.';
    } else if (lower.includes('time') || lower.includes('date')) {
      const now = new Date();
      response = `The current time is ${now.toLocaleTimeString()} on ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}.`;
    } else {
      response = 'OpenCode AI engine unavailable. Using local fallback. Please try restarting the application.';
    }

    this.addMessage(response, 'ai');
    this.addLogEntry('AI: Local fallback response');
    this.updateActivity(`Processed: ${text.substring(0, 30)}...`);
    if (aiCore) aiCore.setActivity(0.5);
    if (this.onResponseCallback) this.onResponseCallback(response);
  }

  addMessage(text, sender) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

    const div = document.createElement('div');
    div.className = `message ${sender}-message`;
    div.innerHTML = `
      <div class="message-avatar">
        ${sender === 'ai'
          ? '<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="14" fill="none" stroke="#00d4ff" stroke-width="1.5" opacity="0.5"/><circle cx="16" cy="16" r="5" fill="#00d4ff" opacity="0.3"/></svg>'
          : '<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="14" fill="none" stroke="#00ff88" stroke-width="1.5" opacity="0.5"/><circle cx="16" cy="10" r="5" fill="#00ff88" opacity="0.4"/><path d="M6 28 Q6 16 16 16 Q26 16 26 28" fill="#00ff88" opacity="0.2"/></svg>'}
      </div>
      <div class="message-content">
        <div class="message-sender">${sender === 'ai' ? 'V.I.E.R.N.E.S.' : 'You'}</div>
        <div class="message-text">${this.escapeHtml(text)}</div>
        <div class="message-time">${timeStr}</div>
      </div>
    `;

    this.messagesEl.appendChild(div);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
    this.messages.push({ text, sender, time: timeStr });
  }

  showTyping() {
    const div = document.createElement('div');
    div.className = 'message ai-message typing-indicator';
    div.id = 'typingIndicator';
    div.innerHTML = `
      <div class="message-avatar">
        <svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="14" fill="none" stroke="#00d4ff" stroke-width="1.5" opacity="0.5"/><circle cx="16" cy="16" r="5" fill="#00d4ff" opacity="0.3"/></svg>
      </div>
      <div class="message-content">
        <div class="message-sender">V.I.E.R.N.E.S.</div>
        <div class="message-text typing-dots"><span>.</span><span>.</span><span>.</span></div>
      </div>
    `;
    this.messagesEl.appendChild(div);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  removeTyping() {
    const el = document.getElementById('typingIndicator');
    if (el) el.remove();
  }

  addLogEntry(text) {
    const span = document.createElement('span');
    span.className = 'log-entry';
    span.textContent = text;
    this.logEl.appendChild(span);
    this.logEl.scrollLeft = this.logEl.scrollWidth;
  }

  updateActivity(text) {
    const list = document.getElementById('activityList');
    const item = document.createElement('div');
    item.className = 'activity-item';
    item.innerHTML = `
      <span class="activity-icon analyzing"></span>
      <span class="activity-text">${text}</span>
      <span class="activity-time">Just now</span>
    `;
    list.insertBefore(item, list.firstChild);
    while (list.children.length > 8) list.removeChild(list.lastChild);
  }

  newConversation() {
    this.messagesEl.innerHTML = '';
    this.messages = [];
    this.isFirstMessage = true;
    if (window.viernes && window.viernes.opencodeReset) {
      window.viernes.opencodeReset();
    }
    this.addMessage('Good evening, sir. All systems are operational. How may I assist you today?', 'ai');
    this.addLogEntry('SYS: New conversation started');
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.viernesChat = new ViernesChat();
});
