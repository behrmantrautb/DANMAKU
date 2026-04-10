// 弾幕アニメーションロジック

const container = document.getElementById('danmaku-container');

// 設定値（デフォルト）
const config = {
  fontSize: 36,         // px
  duration: 8,          // 秒（画面横断にかかる時間）
  opacity: 1.0,
  maxComments: 50,      // 同時表示最大数
};

// レーン管理
// 画面を縦方向に複数レーンに分割し、コメント同士が重ならないようにする
const LANE_HEIGHT_FACTOR = 1.4; // フォントサイズに対するレーン高さの倍率
let lanes = [];
let laneCount = 0;

function initLanes() {
  const laneHeight = config.fontSize * LANE_HEIGHT_FACTOR;
  laneCount = Math.floor(window.innerHeight / laneHeight);
  // 各レーンの使用終了予定時刻を管理（0 = 空き）
  lanes = new Array(laneCount).fill(0);
}

// 空いているレーンを探す
function findAvailableLane() {
  const now = Date.now();
  for (let i = 0; i < laneCount; i++) {
    if (lanes[i] <= now) {
      return i;
    }
  }
  // 全レーンが埋まっている場合はランダムなレーンに配置
  return Math.floor(Math.random() * laneCount);
}

// 現在画面上にあるコメント数を追跡
let activeCommentCount = 0;

// 弾幕コメントを生成して流す
function spawnComment(text) {
  // 最大数チェック: 超えた場合は古いものから強制削除
  if (activeCommentCount >= config.maxComments) {
    const oldest = container.querySelector('.danmaku-comment');
    if (oldest) {
      oldest.remove();
      activeCommentCount--;
    }
  }

  const el = document.createElement('div');
  el.classList.add('danmaku-comment');
  el.textContent = text;
  el.style.fontSize = `${config.fontSize}px`;
  el.style.opacity = config.opacity;

  // レーン配置
  const laneIndex = findAvailableLane();
  const laneHeight = config.fontSize * LANE_HEIGHT_FACTOR;
  const topPos = laneIndex * laneHeight;
  el.style.top = `${topPos}px`;

  // 画面右端からスタート
  el.style.left = '100vw';

  // アニメーション設定
  el.style.animation = `danmaku-flow ${config.duration}s linear forwards`;

  container.appendChild(el);
  activeCommentCount++;

  // テキスト幅を取得して、レーンの占有時間を計算
  // コメントが完全に通過するまでレーンを占有する
  const textWidth = el.offsetWidth;
  const screenWidth = window.innerWidth;
  // コメント全体が画面右端を通過するまでの時間を計算
  const occupyRatio = (textWidth + 50) / (screenWidth + textWidth); // 50pxの余裕
  const occupyDuration = config.duration * occupyRatio * 1000;
  lanes[laneIndex] = Date.now() + occupyDuration;

  // アニメーション終了後にDOM要素を削除（メモリリーク防止）
  el.addEventListener('animationend', () => {
    el.remove();
    activeCommentCount--;
  });
}

// IPCからの新規コメント受信
if (window.danmakuAPI) {
  window.danmakuAPI.onNewComment((data) => {
    spawnComment(data.text);
  });

  // 設定変更通知を受信してリアルタイムに反映
  window.danmakuAPI.onSettingsUpdate((data) => {
    if (data.fontSize !== undefined) config.fontSize = data.fontSize;
    if (data.duration !== undefined) config.duration = data.duration;
    if (data.opacity !== undefined) config.opacity = data.opacity;
    initLanes();
    console.log('[danmaku] Settings updated:', data);
  });
}

// ウィンドウリサイズ時にレーンを再計算
window.addEventListener('resize', () => {
  initLanes();
});

// 初期化
initLanes();

console.log('[danmaku] Overlay renderer loaded');
console.log(`[danmaku] Lane count: ${laneCount}`);
