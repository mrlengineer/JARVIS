class ViernesClock {
  constructor() {
    this.clockEl = document.getElementById('digitalClock');
    this.dateEl = document.getElementById('currentDate');
    this.uptimeEl = document.getElementById('uptimeDisplay');
    this.barUptimeEl = document.getElementById('barUptime');

    this.startTime = Date.now();
    this.update();
    setInterval(() => this.update(), 1000);
  }

  update() {
    const now = new Date();
    this.clockEl.textContent = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    this.dateEl.textContent = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });

    const uptime = Math.floor((Date.now() - this.startTime) / 1000);
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const uptimeStr = `${hours}h ${minutes}m`;
    this.uptimeEl.textContent = uptimeStr;
    this.barUptimeEl.textContent = uptimeStr;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.viernesClock = new ViernesClock();
});
