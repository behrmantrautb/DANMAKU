const { app, BrowserWindow, screen, Tray, Menu, globalShortcut, ipcMain, nativeImage } = require('electron');
const path = require('path');

// .env ファイルから環境変数を読み込む
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { App: SlackApp } = require('@slack/bolt');
const { WebClient } = require('@slack/web-api');
const emoji = require('node-emoji');

let overlayWindow = null;
let settingsWindow = null;
let tray = null;
let slackApp = null;
let danmakuEnabled = true;
let slackConnected = false;

// 設定値
let settings = {
  botToken: process.env.SLACK_BOT_TOKEN || '',
  appToken: process.env.SLACK_APP_TOKEN || '',
  channelIds: process.env.SLACK_CHANNEL_IDS || '',
  fontSize: 36,
  duration: 8,
  opacity: 1.0,
  selectedMonitor: 0,
};

// --- Electron オーバーレイウィンドウ ---

function createOverlayWindow() {
  const displays = screen.getAllDisplays();
  const targetDisplay = displays[settings.selectedMonitor] || displays[0];
  const { x, y, width, height } = targetDisplay.bounds;

  const isWindows = process.platform === 'win32';

  const windowOpts = {
    width: width,
    height: height,
    x: x,
    y: y,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  };

  if (isWindows) {
    // Windows: focusable:falseでフォーカスを奪わない
    windowOpts.focusable = false;
  } else {
    // Linux: type:'toolbar'でタスクバーに表示しない
    windowOpts.type = 'toolbar';
  }

  overlayWindow = new BrowserWindow(windowOpts);

  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  overlayWindow.setBackgroundColor('#00000000');

  // Windows: 最前面レベルを最高に設定
  if (isWindows) {
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  }

  overlayWindow.loadFile(path.join(__dirname, 'overlay.html'));

  if (process.argv.includes('--dev')) {
    overlayWindow.webContents.openDevTools({ mode: 'detach' });
  }

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });

  console.log('[danmaku] Overlay window created');
  console.log(`[danmaku] Display: ${width}x${height} at (${x}, ${y})`);
}

// --- 設定画面ウィンドウ ---

function createSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 520,
    height: 700,
    resizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  settingsWindow.loadFile(path.join(__dirname, 'settings.html'));

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });

  console.log('[danmaku] Settings window opened');
}

// --- オーバーレイにコメント送信 ---

function sendComment(text) {
  if (!danmakuEnabled) return;
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('new-comment', { text });
  }
}

// 設定変更をオーバーレイに通知
function notifySettingsUpdate() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('update-settings', {
      fontSize: settings.fontSize,
      duration: settings.duration,
      opacity: settings.opacity,
    });
  }
}

// --- 弾幕 ON/OFF トグル ---

function toggleDanmaku() {
  danmakuEnabled = !danmakuEnabled;
  console.log(`[danmaku] Danmaku ${danmakuEnabled ? 'ON' : 'OFF'}`);

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    if (danmakuEnabled) {
      overlayWindow.show();
    } else {
      overlayWindow.hide();
    }
  }

  updateTrayMenu();
}

// --- トレイアイコン ---

function createTrayIcon() {
  // シンプルな16x16アイコンをプログラムで生成
  const iconSize = 16;
  const canvas = Buffer.alloc(iconSize * iconSize * 4);
  for (let y = 0; y < iconSize; y++) {
    for (let x = 0; x < iconSize; x++) {
      const idx = (y * iconSize + x) * 4;
      // 赤丸のアイコン
      const cx = iconSize / 2, cy = iconSize / 2, r = 6;
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      if (dist < r) {
        canvas[idx] = 233;    // R
        canvas[idx + 1] = 69;  // G
        canvas[idx + 2] = 96;  // B
        canvas[idx + 3] = 255; // A
      } else {
        canvas[idx + 3] = 0;   // transparent
      }
    }
  }

  const icon = nativeImage.createFromBuffer(canvas, {
    width: iconSize,
    height: iconSize,
  });

  tray = new Tray(icon);
  tray.setToolTip('弾幕オーバーレイ');

  // ダブルクリックでON/OFFトグル
  tray.on('double-click', () => {
    toggleDanmaku();
  });

  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;

  const statusText = slackConnected ? '🟢 Slack接続中' : '🔴 Slack未接続';

  const contextMenu = Menu.buildFromTemplate([
    { label: statusText, enabled: false },
    { type: 'separator' },
    {
      label: danmakuEnabled ? '✅ 弾幕 ON' : '❌ 弾幕 OFF',
      click: () => toggleDanmaku(),
    },
    {
      label: '⚙️ 設定',
      click: () => createSettingsWindow(),
    },
    { type: 'separator' },
    {
      label: '🚪 終了',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.setToolTip(`弾幕オーバーレイ - ${danmakuEnabled ? 'ON' : 'OFF'} | ${statusText}`);
}

// --- グローバルショートカット ---

function registerShortcuts() {
  const shortcut = process.platform === 'darwin' ? 'Cmd+Shift+D' : 'Ctrl+Shift+D';
  const registered = globalShortcut.register(shortcut, () => {
    toggleDanmaku();
  });

  if (registered) {
    console.log(`[danmaku] Global shortcut registered: ${shortcut}`);
  } else {
    console.warn(`[danmaku] Failed to register global shortcut: ${shortcut}`);
  }
}

// --- IPC通信 ---

function setupIPC() {
  // 設定を取得
  ipcMain.handle('get-settings', () => {
    const displays = screen.getAllDisplays();
    const monitors = displays.map((d, i) => ({
      width: d.bounds.width,
      height: d.bounds.height,
      primary: d.id === screen.getPrimaryDisplay().id,
    }));

    return {
      ...settings,
      monitors,
    };
  });

  // 設定を保存
  ipcMain.on('save-settings', (_event, newSettings) => {
    console.log('[danmaku] Settings saved:', newSettings);

    const monitorChanged = settings.selectedMonitor !== newSettings.selectedMonitor;
    const slackChanged =
      settings.botToken !== newSettings.botToken ||
      settings.appToken !== newSettings.appToken ||
      settings.channelIds !== newSettings.channelIds;

    // 設定を更新
    Object.assign(settings, newSettings);

    // 表示設定をオーバーレイに通知
    notifySettingsUpdate();

    // モニターが変更された場合、ウィンドウを移動
    if (monitorChanged) {
      const displays = screen.getAllDisplays();
      const targetDisplay = displays[settings.selectedMonitor] || displays[0];
      const { x, y, width, height } = targetDisplay.bounds;
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.setBounds({ x, y, width, height });
      }
    }

    // Slackトークンが変更された場合、再接続
    if (slackChanged) {
      restartSlack();
    }

    // 設定ウィンドウを閉じる
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.close();
    }
  });

  // 設定画面を閉じる
  ipcMain.on('close-settings', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.close();
    }
  });

  // Slack接続テスト
  ipcMain.handle('test-connection', async (_event, tokens) => {
    try {
      const client = new WebClient(tokens.botToken);
      const result = await client.auth.test();
      return { ok: true, botName: result.user || result.bot_id || 'Bot' };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });
}

// --- Slack Bolt (Socket Mode) ---

function getChannelIds() {
  const ids = settings.channelIds || '';
  return ids.split(',').map(id => id.trim()).filter(id => id.length > 0);
}

async function startSlack() {
  const botToken = settings.botToken;
  const appToken = settings.appToken;

  if (!botToken || !appToken) {
    console.warn('[danmaku] SLACK_BOT_TOKEN or SLACK_APP_TOKEN is not set.');
    console.warn('[danmaku] Running without Slack integration.');
    slackConnected = false;
    updateTrayMenu();
    sendTestMessages();
    return;
  }

  const channelIds = getChannelIds();
  console.log(`[danmaku] Monitoring channels: ${channelIds.length > 0 ? channelIds.join(', ') : '(all channels)'}`);

  slackApp = new SlackApp({
    token: botToken,
    appToken: appToken,
    socketMode: true,
  });

  slackApp.message(async ({ message }) => {
    if (message.bot_id) return;
    if (message.subtype) return;
    if (channelIds.length > 0 && !channelIds.includes(message.channel)) return;

    let text = message.text || '';
    if (text.length === 0) return;

    // Slackの絵文字記法（:innocent: 等）をUnicode絵文字に変換
    text = emoji.emojify(text);

    console.log(`[danmaku] Slack message: ${text}`);
    sendComment(text);
  });

  try {
    await slackApp.start();
    slackConnected = true;
    console.log('[danmaku] Slack Bolt (Socket Mode) connected ⚡');
    updateTrayMenu();
  } catch (error) {
    console.error('[danmaku] Failed to start Slack:', error.message);
    slackConnected = false;
    updateTrayMenu();
    sendTestMessages();
  }
}

async function restartSlack() {
  if (slackApp) {
    try {
      await slackApp.stop();
    } catch (e) { /* ignore */ }
    slackApp = null;
  }
  slackConnected = false;
  updateTrayMenu();
  await startSlack();
}

// --- テストメッセージ（Slack未設定時のフォールバック） ---

function sendTestMessages() {
  const testMessages = [
    'こんにちは！弾幕テストです 🎉',
    'ニコニコ動画風のコメントが流れます',
    'Slackのメッセージがここに表示されるよ！',
    'Hello Danmaku World! 🚀',
    'テスト弾幕 その5',
    '画面を横断するコメント',
    '弾幕ってなんか楽しい 😆',
    'Slack未接続: テストモードで動作中',
    'Ctrl+Shift+D で弾幕ON/OFF切替',
    'トレイアイコンから設定を開けます 🎯',
  ];

  let index = 0;

  const interval = setInterval(() => {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      clearInterval(interval);
      return;
    }

    if (index < testMessages.length) {
      sendComment(testMessages[index]);
      console.log(`[danmaku] Test: ${testMessages[index]}`);
      index++;
    } else {
      clearInterval(interval);
      setTimeout(() => {
        if (overlayWindow && !overlayWindow.isDestroyed()) {
          sendTestMessages();
        }
      }, 5000);
    }
  }, 1000);
}

// --- アプリ起動 ---

app.whenReady().then(() => {
  createOverlayWindow();
  createTrayIcon();
  registerShortcuts();
  setupIPC();

  overlayWindow.webContents.on('did-finish-load', () => {
    console.log('[danmaku] Overlay loaded');
    startSlack();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createOverlayWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  // トレイアプリなので全ウィンドウ閉じても終了しない
});
