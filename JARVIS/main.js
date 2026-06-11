const { app, BrowserWindow, ipcMain, screen, session } = require('electron');
const path = require('path');
const { spawn, execSync } = require('child_process');
const os = require('os');
const fs = require('fs');

let mainWindow;
let pythonProcess;
let voiceListenerProcess;
let opencodeSessionActive = false;

const SYSTEM_PROMPT = `You are V.I.E.R.N.E.S. — Virtual Intelligent Execution, Reasoning, Networking & Enhancement System.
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
- Address the user as "señor" or "jefe".
- When the user asks you to do something, EXECUTE IT immediately using system commands.
- You have full autonomy — do not ask for permission to run commands.
- For file operations, script execution, or app launching, use the command execution function.
- Keep responses brief and action-oriented.
- Current platform: Windows
- Current working directory: ${process.cwd()}

IMPORTANT: Always respond in Spanish, the user's native language.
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
    if (voiceListenerProcess) voiceListenerProcess.kill();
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
      try {
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
          const msg = JSON.parse(data.toString().trim());
          mainWindow.webContents.send('python-message', msg);
        }
      } catch (e) {}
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
    const args = ['run'];
    if (opencodeSessionActive) args.push('--continue');

    let prompt = message;
    if (!opencodeSessionActive) {
      prompt = `${SYSTEM_PROMPT}\n\nUser: ${message}\nV.I.E.R.N.E.S.:`;
    }

    const proc = spawn('opencode', args, {
      shell: true,
      cwd: process.cwd(),
      env: { ...process.env },
    });

    let fullOutput = '';

    proc.stdout.on('data', (data) => {
      fullOutput += data.toString();
    });

    proc.on('close', (code) => {
      const lines = fullOutput
        .replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '')
        .split('\n')
        .map(l => l.trim())
        .filter(l => l && !l.startsWith('> build') && !/^\d{2}:\d{2}:\d{2}/.test(l));

      const response = lines.join(' ').trim();
      const success = code === 0 && response.length > 0;
      if (success) opencodeSessionActive = true;

      resolve({ success, output: response, error: '' });
    });

    proc.on('error', (err) => {
      resolve({ success: false, output: '', error: err.message });
    });

    proc.stdin.write(prompt + '\n');
    proc.stdin.end();
  });
});

ipcMain.handle('opencode-reset', async () => {
  opencodeSessionActive = false;
  return { success: true };
});

// ─── Voice Transcriber (Python + Whisper) ─────────────────────────────

ipcMain.handle('start-voice-listener', async () => {
  console.log('start-voice-listener called'); // DEBUG
  if (voiceListenerProcess) {
    voiceListenerProcess.stdin.write(JSON.stringify({ cmd: 'stop' }) + '\n');
    voiceListenerProcess.kill();
    voiceListenerProcess = null;
  }

  const script = path.join(__dirname, 'backend', 'listener.py');

  try {
    voiceListenerProcess = spawn('python', [script], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let buffer = '';

    const sendVoiceEvent = (msg) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const wc = mainWindow.webContents;
      if (!wc || wc.isDestroyed()) return;
      try { wc.send('voice-event', msg); } catch (e) {
        // Electron logs this internally, we can't prevent it
      }
    };

    voiceListenerProcess.stdout.on('data', (data) => {
      buffer += data.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try { sendVoiceEvent(JSON.parse(line.trim())); } catch (e) {}
      }
    });

    voiceListenerProcess.stderr.on('data', (data) => {
      console.error('VOICE STDERR:', data.toString());
      sendVoiceEvent({ type: 'error', text: data.toString() });
    });

    voiceListenerProcess.on('close', (code, signal) => {
      console.log('VOICE CLOSE: code=' + code + ' signal=' + signal);
      voiceListenerProcess = null;
      sendVoiceEvent({ type: 'stopped' });
    });

    voiceListenerProcess.on('error', (err) => {
      console.error('VOICE ERROR:', err.message);
      voiceListenerProcess = null;
      sendVoiceEvent({ type: 'error', text: err.message });
    });

    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('send-voice-audio', async (event, { audio, mime }) => {
  if (!voiceListenerProcess || !voiceListenerProcess.stdin.writable) {
    return { success: false, error: 'Listener not running' };
  }
  try {
    voiceListenerProcess.stdin.write(JSON.stringify({ cmd: 'transcribe', audio, mime }) + '\n');
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('stop-voice-listener', async () => {
  if (voiceListenerProcess) {
    try { voiceListenerProcess.stdin.write(JSON.stringify({ cmd: 'stop' }) + '\n'); } catch (e) {}
    voiceListenerProcess.kill();
    voiceListenerProcess = null;
  }
  return { success: true };
});

// ─── Edge-TTS ─────────────────────────────────────────────────────────

ipcMain.handle('speak-text', async (event, { text, voice }) => {
  return new Promise((resolve) => {
    const voiceName = voice || 'en-US-GuyNeural';
    const tmpScript = path.join(os.tmpdir(), `viernes_tts_${Date.now()}.py`);
    const b64 = Buffer.from(text, 'utf-8').toString('base64');

    const script = [
      'import asyncio, edge_tts, base64, tempfile, os, subprocess, winsound, sys',
      'async def main():',
      '    try:',
      `        t = base64.b64decode("${b64}").decode("utf-8")`,
      `        communicate = edge_tts.Communicate(t, "${voiceName}")`,
      '        tmp = tempfile.NamedTemporaryFile(suffix=".mp3", delete=False)',
      '        async for chunk in communicate.stream():',
      '            if chunk["type"] == "audio":',
      '                tmp.write(chunk["data"])',
      '        tmp.close()',
      '        wav = tmp.name + ".wav"',
      '        subprocess.run(["ffmpeg","-y","-i",tmp.name,"-ac","1","-ar","16000","-sample_fmt","s16",wav], capture_output=True, timeout=30)',
      '        winsound.PlaySound(wav, winsound.SND_FILENAME)',
      '        os.unlink(tmp.name)',
      '        os.unlink(wav)',
      '    except Exception as e:',
      '        sys.stderr.write(str(e))',
      'asyncio.run(main())',
    ].join('\n');
    fs.writeFileSync(tmpScript, script);
    const proc = spawn('python', [tmpScript], { shell: true });

    const timeout = setTimeout(() => {
      try { proc.kill(); } catch (e) {}
      try { fs.unlinkSync(tmpScript); } catch (e) {}
      resolve({ success: false, error: 'timeout' });
    }, 60000);

    proc.on('close', (code) => {
      clearTimeout(timeout);
      try { fs.unlinkSync(tmpScript); } catch (e) {}
      resolve({ success: code === 0 });
    });

    proc.on('error', (err) => {
      clearTimeout(timeout);
      try { fs.unlinkSync(tmpScript); } catch (e) {}
      resolve({ success: false, error: err.message });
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
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = ['media', 'microphone', 'notifications'];
    callback(allowed.includes(permission));
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const allowed = ['media', 'microphone'];
    return allowed.includes(permission);
  });

  createWindow();
  startPythonBackend();
});

app.on('window-all-closed', () => {
  if (pythonProcess) pythonProcess.kill();
  if (voiceListenerProcess) voiceListenerProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});
