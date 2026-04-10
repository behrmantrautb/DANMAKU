# Electron + Slack Bolt (Socket Mode) 弾幕オーバーレイアプリ開発プロンプト

## 概要

Slackチャンネルに投稿されたメッセージを、デスクトップ上にニコニコ動画風の弾幕（コメント流し）として表示するElectronアプリを開発してください。

## 技術スタック

- **Electron** — デスクトップアプリ（透過オーバーレイウィンドウ）
- **Slack Bolt for JavaScript** — Socket Mode でSlackメッセージをリアルタイム受信
- **Node.js** — ランタイム
- **パッケージ管理** — npm

## ディレクトリ構成

```
danmaku-app/
├── package.json
├── .env.example          # 環境変数テンプレート
├── .gitignore
├── src/
│   ├── main.js           # Electronメインプロセス + Slack Bolt
│   ├── preload.js        # contextBridge によるIPC公開
│   ├── overlay.html      # 弾幕描画画面
│   ├── overlay.js        # 弾幕アニメーションロジック
│   ├── settings.html     # 設定画面UI
│   └── settings.js       # 設定画面ロジック
└── README.md             # セットアップ手順・使い方
```

## 機能要件

### 1. Slack連携（Socket Mode）

- Slack Bolt (Socket Mode) でメッセージイベント (`message.channels`) をリアルタイム受信する
- 環境変数 `SLACK_BOT_TOKEN`（`xoxb-`）と `SLACK_APP_TOKEN`（`xapp-`）で認証する
- `.env` ファイルから `dotenv` で読み込む
- 監視対象のチャンネルIDは設定画面または `.env` で指定可能にする（複数チャンネル対応）
- Bot自身の投稿は弾幕に表示しない（`message.bot_id` をフィルタ）
- サブタイプ付きメッセージ（`message_changed`, `message_deleted` 等）は無視する

### 2. 透過オーバーレイウィンドウ

- `BrowserWindow` を以下の設定で作成する：
  - `transparent: true`
  - `frame: false`
  - `alwaysOnTop: true`
  - `fullscreen: true`（プライマリディスプレイ全体をカバー）
  - `skipTaskbar: true`
  - `focusable: false`（Windowsの場合 `type: 'toolbar'` も検討）
- マウスイベントをスルーさせる（`setIgnoreMouseEvents(true, { forward: true })`）
  - ただし設定操作時はマウスイベントを受け付ける切り替えを入れる
- 背景は完全透明にする（`background-color: transparent`、HTMLのbodyも透明）
- Windows / macOS 両対応を意識する

### 3. 弾幕描画

ニコニコ動画スタイルのコメント流しを実装する：

- **流れるコメント**: 画面右端から左端へCSSアニメーション（`transform: translateX`）で流す
- **レーン制御**: 画面を縦方向に複数レーン（行）に分割し、コメント同士が重ならないようにする
  - 空いているレーンを探して配置する
  - 全レーンが埋まっている場合はランダムなレーンに配置する（完全にブロックしない）
- **テキストスタイル**:
  - フォント: 太字、視認性の高いゴシック体（`"Hiragino Kaku Gothic ProN", "Meiryo", sans-serif`）
  - 文字サイズ: デフォルト36px（設定で変更可能）
  - 文字色: 白（`#FFFFFF`）
  - 縁取り: 黒の `text-shadow` で4方向+対角にシャドウをかけて視認性を確保
  - 例: `text-shadow: -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000;`
- **アニメーション速度**: デフォルト8秒で画面を横断（設定で変更可能: 5〜15秒）
- **フェードアウト**: コメントが左端に到達したらDOM要素を削除する（メモリリーク防止）
- 絵文字対応: Slackの絵文字記法（`:thumbsup:` 等）はテキストとしてそのまま表示する（変換は不要）

### 4. トレイメニュー

- システムトレイにアイコンを表示する（デフォルトアイコンでOK）
- トレイメニューの項目：
  - **弾幕 ON/OFF**: オーバーレイの表示・非表示を切り替え
  - **設定**: 設定ウィンドウを開く
  - **終了**: アプリを終了
- トレイアイコンのダブルクリックで弾幕のON/OFF切り替え

### 5. 設定画面

別ウィンドウ（`BrowserWindow`、通常ウィンドウ）で設定UIを表示する：

- **Slack設定**:
  - Bot Token（`xoxb-`）入力欄
  - App-Level Token（`xapp-`）入力欄
  - 監視チャンネルID（カンマ区切りで複数指定可能）
  - 接続テストボタン（トークンの有効性確認）
- **表示設定**:
  - フォントサイズ（スライダー: 20〜72px）
  - アニメーション速度（スライダー: 5〜15秒）
  - 不透明度（スライダー: 0.3〜1.0）
  - 表示モニター選択（マルチモニター対応）
- 設定値は `electron-store` または JSONファイル（`~/.danmaku-config.json`）で永続化する
- 設定変更はリアルタイムに弾幕表示に反映する（IPCで通知）

### 6. キーボードショートカット

- `Ctrl+Shift+D`（macOS: `Cmd+Shift+D`）: 弾幕表示の ON/OFF トグル
- グローバルショートカットとして登録する（`globalShortcut.register`）

## IPC通信設計

```
main.js (メインプロセス)
  ├── Slack Bolt: メッセージ受信
  │     └─→ IPC 'new-comment' → overlay.js（弾幕描画）
  ├── IPC 'toggle-danmaku' ←→ トレイメニュー / ショートカット
  ├── IPC 'update-settings' ← settings.js（設定変更通知）
  └── IPC 'test-connection' ← settings.js（接続テスト要求）
```

- `preload.js` で `contextBridge.exposeInMainWorld` を使い、レンダラーに安全なAPIのみ公開する
- `nodeIntegration: false`, `contextIsolation: true` を維持する

## 環境変数（.env.example）

```env
SLACK_BOT_TOKEN=xoxb-your-bot-token
SLACK_APP_TOKEN=xapp-your-app-token
SLACK_CHANNEL_IDS=C01XXXXXXXX,C02YYYYYYYY
```

## package.json のscripts

```json
{
  "scripts": {
    "start": "electron .",
    "dev": "electron . --dev"
  }
}
```

## 非機能要件

- **パフォーマンス**: 同時に画面上に表示されるコメントが50個を超えた場合、古いものから強制削除する
- **エラーハンドリング**: Slack接続が切れた場合は自動再接続する（Bolt標準の再接続に任せる）。接続状態をトレイアイコンのツールチップに表示する
- **ログ**: `console.log` でSlack接続状態とメッセージ受信をログ出力する（開発時の確認用）
- **セキュリティ**: `nodeIntegration: false`, `contextIsolation: true` を必ず設定する

## Slack App設定手順（READMEに記載すること）

1. https://api.slack.com/apps で「Create New App」→「From scratch」
2. アプリ名を入力（例: `Danmaku Bot`）、ワークスペースを選択
3. 左メニュー「Socket Mode」→ 有効化 → App-Level Token を生成（スコープ: `connections:write`）→ `xapp-` トークンを控える
4. 左メニュー「OAuth & Permissions」→ Bot Token Scopes に以下を追加:
   - `channels:history`
   - `channels:read`
5. ワークスペースにインストール → `xoxb-` Bot Token を控える
6. 左メニュー「Event Subscriptions」→ 有効化 → 「Subscribe to bot events」に `message.channels` を追加 → Save
7. 対象チャンネルで `/invite @Danmaku Bot` を実行してBotを招待
8. `.env` にトークンとチャンネルIDを記入
9. `npm install && npm start` で起動

## 開発の進め方

以下の順序で段階的に実装してください：

1. **Step 1**: Electronの透過ウィンドウを表示する（弾幕なし、ウィンドウだけ確認）
2. **Step 2**: ハードコードしたテストメッセージで弾幕アニメーションを実装・動作確認
3. **Step 3**: Slack Bolt (Socket Mode) を統合し、実際のSlackメッセージで弾幕表示
4. **Step 4**: トレイメニュー・ショートカット・設定画面を追加
5. **Step 5**: 設定永続化・エラーハンドリング・仕上げ

各ステップごとに動作確認できるようにしてください。
