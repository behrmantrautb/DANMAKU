// 設定画面ロジック

const elements = {
  botToken: document.getElementById('botToken'),
  appToken: document.getElementById('appToken'),
  channelIds: document.getElementById('channelIds'),
  fontSize: document.getElementById('fontSize'),
  fontSizeValue: document.getElementById('fontSizeValue'),
  duration: document.getElementById('duration'),
  durationValue: document.getElementById('durationValue'),
  opacity: document.getElementById('opacity'),
  opacityValue: document.getElementById('opacityValue'),
  monitor: document.getElementById('monitor'),
  testConnectionBtn: document.getElementById('testConnectionBtn'),
  connectionStatus: document.getElementById('connectionStatus'),
  saveBtn: document.getElementById('saveBtn'),
  cancelBtn: document.getElementById('cancelBtn'),
};

// スライダーの値表示を更新
elements.fontSize.addEventListener('input', () => {
  elements.fontSizeValue.textContent = `${elements.fontSize.value}px`;
});

elements.duration.addEventListener('input', () => {
  elements.durationValue.textContent = `${elements.duration.value}秒`;
});

elements.opacity.addEventListener('input', () => {
  elements.opacityValue.textContent = elements.opacity.value;
});

// 設定を画面に反映
function applySettings(settings) {
  if (settings.botToken) elements.botToken.value = settings.botToken;
  if (settings.appToken) elements.appToken.value = settings.appToken;
  if (settings.channelIds) elements.channelIds.value = settings.channelIds;
  if (settings.fontSize) {
    elements.fontSize.value = settings.fontSize;
    elements.fontSizeValue.textContent = `${settings.fontSize}px`;
  }
  if (settings.duration) {
    elements.duration.value = settings.duration;
    elements.durationValue.textContent = `${settings.duration}秒`;
  }
  if (settings.opacity !== undefined) {
    elements.opacity.value = settings.opacity;
    elements.opacityValue.textContent = settings.opacity;
  }

  // モニター選択肢を構築
  if (settings.monitors && settings.monitors.length > 0) {
    elements.monitor.innerHTML = '';
    settings.monitors.forEach((m, i) => {
      const option = document.createElement('option');
      option.value = i;
      option.textContent = `モニター ${i + 1}: ${m.width}x${m.height}${m.primary ? ' (プライマリ)' : ''}`;
      elements.monitor.appendChild(option);
    });
    if (settings.selectedMonitor !== undefined) {
      elements.monitor.value = settings.selectedMonitor;
    }
  }
}

// 現在の設定を取得して表示
async function loadSettings() {
  const settings = await window.danmakuAPI.getSettings();
  applySettings(settings);
}

// 接続テスト
elements.testConnectionBtn.addEventListener('click', async () => {
  const status = elements.connectionStatus;
  status.className = 'status loading';
  status.textContent = '接続テスト中...';

  try {
    const result = await window.danmakuAPI.testConnection({
      botToken: elements.botToken.value,
      appToken: elements.appToken.value,
    });

    if (result.ok) {
      status.className = 'status success';
      status.textContent = `✅ 接続成功！Bot: ${result.botName}`;
    } else {
      status.className = 'status error';
      status.textContent = `❌ 接続失敗: ${result.error}`;
    }
  } catch (err) {
    status.className = 'status error';
    status.textContent = `❌ エラー: ${err.message}`;
  }
});

// 保存ボタン
elements.saveBtn.addEventListener('click', () => {
  const settings = {
    botToken: elements.botToken.value,
    appToken: elements.appToken.value,
    channelIds: elements.channelIds.value,
    fontSize: parseInt(elements.fontSize.value, 10),
    duration: parseFloat(elements.duration.value),
    opacity: parseFloat(elements.opacity.value),
    selectedMonitor: parseInt(elements.monitor.value, 10),
  };

  window.danmakuAPI.saveSettings(settings);
});

// キャンセルボタン
elements.cancelBtn.addEventListener('click', () => {
  window.danmakuAPI.closeSettings();
});

// 起動時に設定を読み込む
loadSettings();
