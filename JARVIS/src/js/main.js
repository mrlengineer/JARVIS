class ViernesMain {
  constructor() {
    this.bootMessages = [
      'SYS: Initializing V.I.E.R.N.E.S. core systems...',
      'SYS: Loading neural network protocols...',
      'SYS: Calibrating quantum processing units...',
      'SYS: Establishing secure communication channels...',
      'SYS: Synchronizing AI database...',
      'SYS: Applying new configuration...',
      'AI Core synchronized.',
      'Neural network online.',
    ];

    this.init();
  }

  init() {
    this.bootSequence();

    window.viernes.onPythonMessage((data) => {
      this.handlePythonMessage(data);
    });
  }

  bootSequence() {
    const logEl = document.getElementById('statusLog');
    logEl.innerHTML = '';

    this.bootMessages.forEach((msg, index) => {
      setTimeout(() => {
        const span = document.createElement('span');
        span.className = 'log-entry';
        if (msg.startsWith('AI') || msg.startsWith('Neural')) {
          span.style.color = '#00d4ff';
        }
        span.textContent = msg;
        logEl.appendChild(span);
        logEl.scrollLeft = logEl.scrollWidth;

        if (index === this.bootMessages.length - 1) {
          document.getElementById('taskStatus').textContent = msg;
        }
      }, index * 400);
    });

    setTimeout(() => {
      const cpu = document.getElementById('cpuValue');
      const ram = document.getElementById('ramValue');
      if (cpu) cpu.textContent = '0%';
      if (ram) ram.textContent = '0%';
    }, this.bootMessages.length * 400 + 500);
  }

  handlePythonMessage(data) {
    if (data.type === 'response') {
      if (window.viernesChat) {
        window.viernesChat.addMessage(data.content, 'ai');
      }
    } else if (data.type === 'log') {
      const logEl = document.getElementById('statusLog');
      const span = document.createElement('span');
      span.className = 'log-entry';
      span.textContent = data.content;
      logEl.appendChild(span);
      logEl.scrollLeft = logEl.scrollWidth;
    } else if (data.type === 'system') {
      const barStatus = document.getElementById('taskStatus');
      if (barStatus) barStatus.textContent = data.content;
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.viernesMain = new ViernesMain();
});
