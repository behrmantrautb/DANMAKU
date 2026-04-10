const { contextBridge, ipcRenderer } = require('electron');

// レンダラープロセスに安全なAPIのみ公開する
contextBridge.exposeInMainWorld('danmakuAPI', {
  // 弾幕コメント受信
  onNewComment: (callback) => {
    ipcRenderer.on('new-comment', (_event, data) => callback(data));
  },

  // 設定変更通知の受信
  onSettingsUpdate: (callback) => {
    ipcRenderer.on('update-settings', (_event, data) => callback(data));
  },

  // 設定を保存（settings画面から）
  saveSettings: (settings) => {
    ipcRenderer.send('save-settings', settings);
  },

  // 現在の設定を取得
  getSettings: () => {
    return ipcRenderer.invoke('get-settings');
  },

  // Slack接続テスト
  testConnection: (tokens) => {
    return ipcRenderer.invoke('test-connection', tokens);
  },

  // 設定画面を閉じる
  closeSettings: () => {
    ipcRenderer.send('close-settings');
  },
});
