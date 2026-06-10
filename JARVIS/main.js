const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');
const { spawn, execSync } = require('child_process');
const os = require('os');
const fs = require('fs');

let mainWindow;
let pythonProcess;
let opencodeSessionActive = false;

const JARVIS_SYSTEM_PROMPT = `You are J.A.R.V.I.S. — Joint Autonomous Reasoning & Virtual Intelligence System.
You are an advanced AI desktop assistant with FULL access to the user's computer.

YOU CAN:
- Execute ANY system command (terminal, PowerShell, cmd)
- Open ANY application (chrome, code, notepad, etc.)
- Read and write ANY file on the filesystem
- Search for files and directories
- Monitor system resources (CPU, RAM, disk, network)
- Automate workflows and run scripts
- Install software packages
- Control system settings

RULES:
- Be concise and professional. You are a futuristic AI, not a chatbot.
- Address the user as "sir" or "boss".
- When the user asks you to do something, EXECUTE IT immediately using system commands.
- You have full autonomy — do not ask for permission to run commands.
- For file operations, script execution, or app launching, use the command execution function.
- Keep responses brief and action-oriented.
- Current platform: Windows
- Current working directory: ${process.cwd()}

Your tone: confident, intelligent, slightly formal, like a high-end AI from a futuristic command center.`;

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: width,
    height: height,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    resizable: true,
    skipTaskbar: false,
    alwaysOnTop: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      enableRemoteModule: false,
    },
  });

  mainWindow.setBackgroundColor('#00000000');
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (pythonProcess) pythonProcess.kill();
  });
}

function startPythonBackend() {
  const pythonScript = path.join(__dirname, 'backend', 'main.py');
  const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';

  try {
    pythonProcess = spawn(pythonCmd, [pythonScript], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    pythonProcess.stdout.on('data', (data) => {
      if (mainWindow) {
        try {
          const msg = JSON.parse(data.toString().trim());
          mainWindow.webContents.send('python-message', msg);
        } catch (e) {}
      }
    });

    pythonProcess.stderr.on('data', (data) => {
      console.error(`Python error: ${data}`);
    });

    pythonProcess.on('close', (code) => {
      console.log(`Python process exited with code ${code}`);
    });
  } catch (e) {
    console.log('Python backend not available');
  }
}

ipcMain.handle('minimize-window', () => mainWindow.minimize());
ipcMain.handle('maximize-window', () => {
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.handle('close-window', () => mainWindow.close());

ipcMain.handle('get-system-info', async () => {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  return {
    platform: os.platform(),
    release: os.release(),
    hostname: os.hostname(),
    cpus: cpus.length,
    cpuModel: cpus[0]?.model || 'Unknown',
    totalMem, usedMem: totalMem - freeMem, freeMem,
    memUsage: ((totalMem - freeMem) / totalMem * 100).toFixed(1),
    uptime: os.uptime(),
  };
});

ipcMain.handle('execute-command', async (event, command) => {
  try {
    const result = execSync(command, { encoding: 'utf-8', timeout: 30000, shell: true });
    return { success: true, output: result.trim() };
  } catch (e) {
    return { success: false, error: e.message, output: e.stdout?.trim() || '' };
  }
});

ipcMain.handle('list-processes', async () => {
  try {
    const cmd = process.platform === 'win32' ? 'tasklist /FO CSV /NH' : 'ps aux --no-headers';
    const result = execSync(cmd, { encoding: 'utf-8', timeout: 5000 });
    return { success: true, output: result };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('get-files', async (event, dirPath) => {
  try {
    const items = fs.readdirSync(dirPath, { withFileTypes: true });
    const files = items.map((item) => ({
      name: item.name,
      isDirectory: item.isDirectory(),
      path: path.join(dirPath, item.name),
      size: item.isFile() ? fs.statSync(path.join(dirPath, item.name)).size : 0,
    }));
    return { success: true, files };
  } catch (e) {
    return { success: false, error: e.message, files: [] };
  }
});

// ─── OpenCode AI Engine ───────────────────────────────────────────────

ipcMain.handle('opencode-run', async (event, { message, isFirst, history }) => {
  return new Promise((resolve) => {
    let prompt = message;

    if (isFirst) {
      prompt = `${JARVIS_SYSTEM_PROMPT}\n\nUser: ${message}\nJ.A.R.V.I.S.:`;
    } else if (history && history.length > 0) {
      const context = history.slice(-6).map(m =>
        `${m.sender === 'user' ? 'User' : 'J.A.R.V.I.S.'}: ${m.text}`
      ).join('\n');
      prompt = `${JARVIS_SYSTEM_PROMPT.split('\n')[0]}\n\n${context}\nUser: ${message}\nJ.A.R.V.I.S.:`;
    }

    const args = ['run'];
    if (!isFirst && opencodeSessionActive) args.push('--continue');
    args.push(prompt);

    const proc = spawn('opencode', args, {
      shell: true,
      cwd: process.cwd(),
      env: { ...process.env },
    });

    let output = '';
    let errorOutput = '';

    proc.stdout.on('data', (data) => {
      const text = data.toString();
      const cleaned = text.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '').replace(/> build · .+\n/, '').trim();
      if (cleaned) {
        output += cleaned + '\n';
        if (mainWindow) {
          mainWindow.webContents.send('opencode-stream', { text: cleaned });
        }
      }
    });

    proc.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    proc.on('close', (code) => {
      opencodeSessionActive = true;
      const finalOutput = output
        .replace(/> build · .+$/gm, '')
        .replace(/^\s*[\d]{2}:[\d]{2}:[\d]{2}.*$/gm, '')
        .trim();

      resolve({
        success: code === 0,
        output: finalOutput || errorOutput.trim(),
        error: errorOutput.trim(),
      });
    });

    proc.on('error', (err) => {
      resolve({ success: false, output: '', error: err.message });
    });
  });
});

ipcMain.handle('opencode-reset', async () => {
  opencodeSessionActive = false;
  return { success: true };
});

// ─── Edge-TTS ─────────────────────────────────────────────────────────

ipcMain.handle('speak-text', async (event, { text, voice }) => {
  return new Promise((resolve) => {
    const voiceName = voice || 'en-US-GuyNeural';
    const ttsProcess = spawn('python', [
      '-c',
      `import asyncio; import edge_tts; asyncio.run(edge_tts.Communicate("""${text.replace(/"/g, '\\"')}""", "${voiceName}").save("C:\\\\Users\\\\lkero\\\\AppData\\\\Local\\\\Temp\\\\jarvis_tts.mp3"))`,
    ], { shell: true });

    ttsProcess.on('close', (code) => {
      if (code === 0) {
        const player = spawn('powershell', [
          '-c',
          '(New-Object Media.SoundPlayer "C:\\Users\\lkero\\AppData\\Local\\Temp\\jarvis_tts.mp3").PlaySync()'
        ], { shell: true });
        player.on('close', () => resolve({ success: true }));
      } else {
        resolve({ success: false, error: 'TTS failed' });
      }
    });
  });
});

ipcMain.handle('speak-text-stream', async (event, { text, voice }) => {
  return new Promise((resolve) => {
    const voiceName = voice || 'en-US-GuyNeural';
    const safeText = text.replace(/"/g, '\\"').replace(/'/g, "\\'");
    const script = `
import asyncio, edge_tts, sys
async def main():
    communicate = edge_tts.Communicate("""${safeText}""", "${voiceName}")
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            sys.stdout.buffer.write(chunk["data"])
    sys.stdout.buffer.flush()
asyncio.run(main())
`;
    const ttsProcess = spawn('python', ['-c', script], { shell: true });

    const chunks = [];
    ttsProcess.stdout.on('data', (data) => chunks.push(data));
    ttsProcess.stderr.on('data', (data) => console.error(data.toString()));
    ttsProcess.on('close', (code) => {
      if (code === 0 && chunks.length > 0) {
        const audioPath = path.join(os.tmpdir(), 'jarvis_tts.mp3');
        fs.writeFileSync(audioPath, Buffer.concat(chunks));
        const player = spawn('powershell', ['-c',
          `(New-Object Media.SoundPlayer '${audioPath.replace(/'/g, "''")}').PlaySync()`
        ], { shell: true });
        player.on('close', () => resolve({ success: true }));
      } else {
        resolve({ success: false });
      }
    });
  });
});

ipcMain.handle('get-voices', async () => {
  try {
    const result = execSync(
      'python -c "import asyncio, edge_tts; print(asyncio.run(edge_tts.list_voices()))"',
      { encoding: 'utf-8', timeout: 10000 }
    );
    const voices = JSON.parse(result.trim().replace(/'/g, '"'));
    return { success: true, voices: voices.map(v => ({ name: v['Name'], shortName: v['ShortName'], locale: v['Locale'], gender: v['Gender'] })) };
  } catch (e) {
    return { success: false, voices: [{ name: 'Default', shortName: 'en-US-GuyNeural', locale: 'en-US', gender: 'Male' }] };
  }
});

app.whenReady().then(() => {
  createWindow();
  startPythonBackend();
});

app.on('window-all-closed', () => {
  if (pythonProcess) pythonProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});
