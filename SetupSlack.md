
## Slack App設定手順（READMEに記載すること）

### Step 1: Slack Appを作成する

1. https://api.slack.com/apps を開く
2. 「Create New App」→「From scratch」を選択
3. App Name を入力（例: `Danmaku Bot`）
4. ワークスペースを選択 →「Create App」

### Step 2: Bot Token Scopes を設定する

1. 左メニュー「Features」→「OAuth & Permissions」
2. 「Bot Token Scopes」セクションで以下の2つを追加：
   - `channels:history`（チャンネルのメッセージ読み取り）
   - `channels:read`（チャンネル情報の読み取り）
3. **まだ「Install to Workspace」は押さない**（後続の設定を先に済ませる）

### Step 3: Event Subscriptions を設定する

1. 左メニュー「Features」→「Event Subscriptions」
2. 「Enable Events」を ON にする
3. 「Subscribe to bot events」を展開する
4. 「Add Bot User Event」→ `message.channels` を追加
5. 右下「Save Changes」をクリック

### Step 4: Socket Mode を有効化する → `SLACK_APP_TOKEN` を取得

1. 左メニュー「Settings」→「Socket Mode」
2. 「Enable Socket Mode」を ON にする
3. App-Level Token の生成を求められるので、トークン名を入力（例: `danmaku-socket`）
4. スコープ `connections:write` を追加
5. 「Generate」をクリック
6. 表示される `xapp-` で始まるトークンを控える → これが **`SLACK_APP_TOKEN`**

### Step 5: ワークスペースにインストールする → `SLACK_BOT_TOKEN` を取得

1. 左メニュー「Features」→「OAuth & Permissions」
2. ページ上部「Install to Workspace」→「許可する」をクリック
3. インストール完了後、同じページの「OAuth Tokens for Your Workspace」セクションに `xoxb-` で始まる **Bot User OAuth Token** が表示される
4. このトークンを控える → これが **`SLACK_BOT_TOKEN`**

### Step 6: チャンネルIDを取得する → `SLACK_CHANNEL_IDS`

1. Slackで弾幕表示したいチャンネルを開く
2. チャンネル名をクリック → チャンネル詳細を開く
3. 詳細の一番下にチャンネルIDが表示される（`C` で始まる文字列、例: `XXXXXXXXXXXXX`）
4. 複数チャンネルの場合はカンマ区切りで控える

### Step 7: Botをチャンネルに招待する

対象チャンネルで以下を投稿する：

```
/invite @Danmaku Bot
```

（App名で指定。Bot名が異なる場合は適宜変更）

### Step 8: `.env` に記入して起動

```dotenv
SLACK_BOT_TOKEN=xoxb-ここに控えたトークン
SLACK_APP_TOKEN=xapp-ここに控えたトークン
SLACK_CHANNEL_IDS=XXXXXXXXXXXXX
```