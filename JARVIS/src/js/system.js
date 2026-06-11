class ViernesSystem {
  constructor() {
    this.initialized = false;
    this.systemInfo = null;

    this.init();
  }

  async init() {
    try {
      if (window.viernes && window.viernes.getSystemInfo) {
        this.systemInfo = await window.viernes.getSystemInfo();
        this.initialized = true;
      }
    } catch (e) {
      console.warn('System monitoring running in simulation mode');
    }

    this.startMonitoring();

    document.querySelectorAll('.app-item').forEach((app) => {
      app.addEventListener('click', () => this.launchApp(app.dataset.app));
    });

    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => this.switchView(tab));
    });

    this.loadInitialData();
  }

  async startMonitoring() {
    const update = async () => {
      await this.updateMetrics();
      setTimeout(update, 2000);
    };
    update();
  }

  async updateMetrics() {
    if (this.initialized && this.systemInfo) {
      const memPercent = parseFloat(this.systemInfo.memUsage) || 0;
      const cpuPercent = await this.simulateCpu();

      this.updateCpu(cpuPercent);
      this.updateGpu(cpuPercent * 0.6);
      this.updateRam(memPercent);
      this.updateStorage(42);
      this.updateNetwork(15 + Math.random() * 30);

      this.updateProcessList();
    } else {
      this.simulateMetrics();
    }
  }

  simulateCpu() {
    return 20 + Math.random() * 40;
  }

  simulateMetrics() {
    const cpu = 15 + Math.random() * 35;
    const gpu = 10 + Math.random() * 25;
    const ram = 30 + Math.random() * 30;
    const storage = 42;
    const net = 10 + Math.random() * 40;

    this.updateCpu(cpu);
    this.updateGpu(gpu);
    this.updateRam(ram);
    this.updateStorage(storage);
    this.updateNetwork(net);

    this.updateProcessList();
  }

  updateCpu(val) {
    const rounded = Math.round(val);
    this.setMetric('cpuValue', `${rounded}%`);
    this.setMetric('cpuPercent', `${rounded}%`);
    this.setBar('cpuBar', val);
    this.setBar('cpuFill', val);
  }

  updateGpu(val) {
    const rounded = Math.round(val);
    this.setMetric('gpuValue', `${rounded}%`);
    this.setMetric('gpuPercent', `${rounded}%`);
    this.setBar('gpuBar', val);
    this.setBar('gpuFill', val);
  }

  updateRam(val) {
    const rounded = Math.round(val);
    this.setMetric('ramValue', `${rounded}%`);
    this.setMetric('ramPercent', `${rounded}%`);
    this.setBar('ramBar', val);
    this.setBar('ramFill', val);
  }

  updateStorage(val) {
    const rounded = Math.round(val);
    this.setMetric('storageValue', `${rounded}%`);
    this.setMetric('storagePercent', `${rounded}%`);
    this.setBar('storageBar', val);
    this.setBar('storageFill', val);
  }

  updateNetwork(val) {
    const mbps = Math.round(val);
    this.setMetric('netPercent', `${mbps} Mbps`);
    this.setBar('netFill', val);
  }

  setMetric(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  setBar(id, value) {
    const el = document.getElementById(id);
    if (el) el.style.width = `${Math.min(value, 100)}%`;
  }

  updateProcessList() {
    const processNames = [
      { name: 'System', cpu: 2 + Math.random() * 3 },
      { name: 'V.I.E.R.N.E.S.', cpu: 4 + Math.random() * 5 },
      { name: 'chrome.exe', cpu: 8 + Math.random() * 12 },
      { name: 'code.exe', cpu: 3 + Math.random() * 4 },
      { name: 'explorer.exe', cpu: 1 + Math.random() * 2 },
    ];

    const container = document.getElementById('processList');
    let html = '<div class="process-header">Top Processes</div>';

    processNames.sort((a, b) => b.cpu - a.cpu);
    processNames.slice(0, 4).forEach((p) => {
      html += `
        <div class="process-item">
          <span>${p.name}</span>
          <span>${Math.round(p.cpu)}%</span>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  async launchApp(appName) {
    if (window.viernesChat) {
      const commands = {
        chrome: 'start chrome',
        code: 'code',
        spotify: 'start spotify',
        terminal: 'start cmd',
        explorer: 'start explorer',
        settings: 'start ms-settings:',
      };

      const cmd = commands[appName] || appName;
      window.viernesChat.addLogEntry(`SYS: Launching ${appName}...`);

      if (window.viernes && window.viernes.executeCommand) {
        await window.viernes.executeCommand(cmd);
      }
    }
  }

  switchView(tab) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');

    const view = tab.dataset.view;
    document.querySelectorAll('.workspace-view').forEach((v) => v.classList.remove('active'));

    const viewMap = {
      chat: 'chatView',
      tasks: 'tasksView',
      research: 'researchView',
      automation: 'automationView',
      system: 'systemView',
    };

    const targetView = document.getElementById(viewMap[view]);
    if (targetView) {
      targetView.classList.add('active');

      if (view !== 'chat') {
        const sphere = document.getElementById('aiSphereContainer');
        if (sphere) sphere.style.display = 'none';
      } else {
        const sphere = document.getElementById('aiSphereContainer');
        if (sphere) sphere.style.display = 'flex';
      }
    }
  }

  async loadInitialData() {
    if (!window.viernes || !window.viernes.getFiles) return;

    try {
      const homeDir = this.systemInfo
        ? `C:\\Users\\${this.systemInfo.hostname}`
        : process.env.USERPROFILE || 'C:\\Users\\Public';

      const result = await window.viernes.getFiles('C:\\Users');
      if (result.success && result.files) {
        this.updateFileList(result.files);
      }
    } catch (e) {}
  }

  updateFileList(files) {
    const container = document.getElementById('fileList');
    const dirs = files.filter((f) => f.isDirectory).slice(0, 2);
    const fileItems = files.filter((f) => !f.isDirectory).slice(0, 2);

    container.innerHTML = '';
    dirs.forEach((d) => {
      const div = document.createElement('div');
      div.className = 'file-item';
      div.innerHTML = `<span class="file-icon">&#128193;</span><span class="file-name">${d.name}</span>`;
      container.appendChild(div);
    });
    fileItems.forEach((f) => {
      const div = document.createElement('div');
      div.className = 'file-item';
      div.innerHTML = `<span class="file-icon">&#9881;</span><span class="file-name">${f.name}</span>`;
      container.appendChild(div);
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.viernesSystem = new ViernesSystem();
});
