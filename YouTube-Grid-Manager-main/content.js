// ============================
// グローバル変数
// ============================
let processedVideoIds = new Set();
let allVideoData = new Map();
let observer = null;
let videoCounter = 0;
let isCompactMode = false;
let isDarkMode = false;

const DEFAULT_SETTINGS = {
  displayMode: 'grid',
  gridColumns: 5,
  mainBgColor: '#f5f5f7',
  controlsBgColor: '#ffffff',
  itemBgColor: '#ffffff',
  textColor: '#1d1d1f',
  borderColor: '#d2d2d7',
  darkMode: false,
  compactMode: false,
};

const DARK_COLORS = {
  mainBgColor: '#111111',
  controlsBgColor: '#1c1c1e',
  itemBgColor: '#2c2c2e',
  textColor: '#f5f5f7',
  borderColor: '#3a3a3c',
};
const LIGHT_COLORS = {
  mainBgColor: '#f5f5f7',
  controlsBgColor: '#ffffff',
  itemBgColor: '#ffffff',
  textColor: '#1d1d1f',
  borderColor: '#d2d2d7',
};

// ============================
// スタイル適用（コンテナスコープのみ）
// ============================
function applyStyles(settings) {
  // document.documentElement ではなくコンテナに限定してCSS変数をセット
  const container = document.getElementById('youtube-grid-manager-container');
  if (!container) return;
  container.style.setProperty('--main-bg-color', settings.mainBgColor);
  container.style.setProperty('--controls-bg-color', settings.controlsBgColor);
  container.style.setProperty('--item-bg-color', settings.itemBgColor);
  container.style.setProperty('--text-color', settings.textColor);
  container.style.setProperty('--border-color', settings.borderColor);
  // グリッドの列数
  const gridContainer = document.getElementById('grid-container');
  if (gridContainer) gridContainer.style.gridTemplateColumns = `repeat(${settings.gridColumns}, 1fr)`;
  // コンテナ自体の背景とテキストも
  container.style.backgroundColor = settings.mainBgColor;
  container.style.color = settings.textColor;
}

function applyProgressBarTheme(dark) {
  const prog = document.getElementById('ygm-progress-container');
  if (prog) {
    prog.style.backgroundColor = dark ? 'rgba(17,17,17,0.92)' : 'rgba(255,255,255,0.92)';
    prog.style.borderTopColor = dark ? '#3a3a3c' : '#d2d2d7';
  }
  const label = document.getElementById('ygm-progress-label');
  const total = document.getElementById('ygm-total-duration');
  if (label) label.style.color = dark ? '#98989d' : '#6e6e73';
  if (total) total.style.color = dark ? '#98989d' : '#6e6e73';
  const track = document.getElementById('ygm-progress-track');
  if (track) track.style.backgroundColor = dark ? '#3a3a3c' : '#e5e5ea';
  // FABボタン群
  document.querySelectorAll('.ygm-fab:not(.ygm-fab-primary)').forEach(btn => {
    btn.style.backgroundColor = dark ? 'rgba(44,44,46,0.92)' : 'rgba(255,255,255,0.92)';
    btn.style.borderColor = dark ? '#3a3a3c' : '#d2d2d7';
    const svg = btn.querySelector('svg');
    if (svg) svg.style.stroke = dark ? '#f5f5f7' : '#1d1d1f';
  });
}

// ============================
// ダークモード
// ============================
async function applyDarkMode(dark) {
  isDarkMode = dark;
  const settings = await loadSettings();
  const colors = dark ? DARK_COLORS : LIGHT_COLORS;
  Object.assign(settings, colors, { darkMode: dark });
  await saveSettings(settings);
  applyStyles(settings);
  applyProgressBarTheme(dark);
  updateColorPickers(settings);

  // コントロールパネル自体の色も直接セット（CSS変数が効く範囲外への保険）
  const controls = document.getElementById('controls-container');
  if (controls) {
    controls.style.backgroundColor = settings.controlsBgColor;
    controls.style.borderColor = settings.borderColor;
  }

  const btn = document.getElementById('ygm-darkmode-toggle');
  if (btn) btn.innerHTML = dark ? moonIcon() : sunIcon();
}

function sunIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
}
function moonIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
}

// ============================
// コンパクトモード
// ============================
function applyCompactMode(compact) {
  isCompactMode = compact;
  document.querySelectorAll('.tag-input').forEach(el => { el.style.display = compact ? 'none' : ''; });
  document.querySelectorAll('.video-duration').forEach(el => { el.style.bottom = compact ? '6px' : '36px'; });
  const btn = document.getElementById('ygm-compact-toggle');
  if (btn) {
    btn.title = compact ? '詳細モード' : 'コンパクトモード';
    btn.classList.toggle('active', compact);
  }
}

// ============================
// 合計再生時間
// ============================
function parseDurationToSeconds(str) {
  if (!str || str === 'N/A') return 0;
  const parts = str.trim().split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}
function formatTotalDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `合計 ${h}時間${m}分`;
  return `合計 ${m}分`;
}
function updateTotalDuration() {
  const el = document.getElementById('ygm-total-duration');
  if (!el) return;
  let total = 0;
  allVideoData.forEach(v => { total += parseDurationToSeconds(v.duration); });
  el.textContent = total > 0 ? formatTotalDuration(total) : '';
}

// ============================
// 未視聴マーク
// ============================
function loadWatched() {
  if (_storageCache) return Promise.resolve(_storageCache.watched || {});
  return new Promise(resolve => { chrome.storage.local.get({ watched: {} }, d => resolve(d.watched)); });
}
function saveWatched(watched) {
  chrome.storage.local.set({ watched });
  if (_storageCache) _storageCache.watched = watched;
}
async function toggleWatched(videoId) {
  const watched = await loadWatched();
  watched[videoId] = !watched[videoId];
  saveWatched(watched);
  updateWatchedUI(videoId, watched[videoId]);
  return watched[videoId];
}
function updateWatchedUI(videoId, isWatched) {
  const item = document.querySelector(`.grid-item[data-video-id="${videoId}"]`);
  if (!item) return;
  item.classList.toggle('watched', isWatched);
  const btn = item.querySelector('.watched-btn');
  if (btn) {
    btn.title = isWatched ? '視聴済み（クリックで解除）' : '未視聴';
    btn.innerHTML = isWatched ? watchedOnIcon() : watchedOffIcon();
  }
}
function watchedOnIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
}
function watchedOffIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/></svg>`;
}

// ============================
// タグプリセット管理
// ============================
function loadPresetTags() {
  return new Promise(resolve => { chrome.storage.local.get({ presetTags: [] }, d => resolve(d.presetTags)); });
}
function savePresetTags(tags) { chrome.storage.local.set({ presetTags: tags }); }

async function renderPresetTagPanel() {
  const panel = document.getElementById('preset-tag-panel');
  if (!panel) return;
  const presets = await loadPresetTags();
  panel.innerHTML = `
    <div class="preset-tag-header">
      <span>タグプリセット</span>
      <div class="preset-tag-add-row">
        <input type="text" id="preset-tag-input" class="search-input" placeholder="新しいタグ..." style="width:140px;font-size:12px;padding:4px 10px;">
        <button id="preset-tag-add-btn" class="control-button" style="font-size:12px;padding:4px 10px;">追加</button>
      </div>
    </div>
    <div class="preset-tag-chips">
      ${presets.map((t, i) => `
        <span class="preset-chip" data-tag="${t}">
          ${t}<button class="preset-chip-del" data-index="${i}" title="削除">×</button>
        </span>
      `).join('')}
      ${presets.length === 0 ? '<span style="font-size:11px;color:#6e6e73;">まだプリセットがありません</span>' : ''}
    </div>
  `;

  document.getElementById('preset-tag-add-btn').addEventListener('click', async () => {
    const input = document.getElementById('preset-tag-input');
    const val = input.value.trim();
    if (!val) return;
    const presets = await loadPresetTags();
    if (!presets.includes(val)) { presets.push(val); savePresetTags(presets); }
    input.value = '';
    renderPresetTagPanel();
  });
  document.getElementById('preset-tag-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('preset-tag-add-btn').click();
  });

  panel.querySelectorAll('.preset-chip-del').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const idx = parseInt(btn.dataset.index, 10);
      const presets = await loadPresetTags();
      presets.splice(idx, 1);
      savePresetTags(presets);
      renderPresetTagPanel();
    });
  });

  // プリセットチップをクリックしてフォーカス中のタグ入力に適用
  panel.querySelectorAll('.preset-chip').forEach(chip => {
    chip.addEventListener('click', e => {
      if (e.target.classList.contains('preset-chip-del')) return;
      const tag = chip.dataset.tag;
      const focused = document.activeElement;
      if (focused && focused.classList.contains('tag-input')) {
        focused.value = tag;
        focused.dispatchEvent(new Event('input'));
      }
    });
  });
}

// ============================
// 複合条件フィルター
// ============================
let activeFilters = { query: '', watchedOnly: false, unwatchedOnly: false, minDuration: 0, maxDuration: 0 };

async function applyFilters() {
  const watched = await loadWatched();
  const q = activeFilters.query.toLowerCase();
  document.querySelectorAll('.grid-item').forEach(item => {
    const video = allVideoData.get(item.dataset.videoId);
    if (!video) return;
    const text = `${video.title} ${video.channel} ${video.tag}`.toLowerCase();
    const isWatched = !!watched[video.id];
    const secs = parseDurationToSeconds(video.duration);

    let visible = true;
    if (q && !text.includes(q)) visible = false;
    if (activeFilters.watchedOnly && !isWatched) visible = false;
    if (activeFilters.unwatchedOnly && isWatched) visible = false;
    if (activeFilters.minDuration > 0 && secs < activeFilters.minDuration * 60) visible = false;
    if (activeFilters.maxDuration > 0 && secs > activeFilters.maxDuration * 60) visible = false;

    item.style.display = visible ? '' : 'none';
  });
}

// ============================
// Markdownエクスポート
// ============================
async function exportToMarkdown() {
  if (allVideoData.size === 0) { alert('エクスポートする動画がありません。'); return; }
  const watched = await loadWatched();
  const sorted = Array.from(allVideoData.values()).sort((a, b) => a.number - b.number);

  let playlistTitle = 'YouTube Playlist';
  const headerTitleEl = document.querySelector('yt-formatted-string.ytd-playlist-header-renderer a');
  if (headerTitleEl) playlistTitle = headerTitleEl.textContent.trim();

  const totalSecs = sorted.reduce((s, v) => s + parseDurationToSeconds(v.duration), 0);

  const lines = [
    `# ${playlistTitle}`,
    ``,
    `> 合計 ${sorted.length} 本 / ${formatTotalDuration(totalSecs)}  `,
    `> エクスポート日時: ${new Date().toLocaleDateString('ja-JP')}`,
    ``,
    `---`,
    ``,
  ];

  sorted.forEach(v => {
    const check = watched[v.id] ? '[x]' : '[ ]';
    const tag = v.tag ? ` \`${v.tag}\`` : '';
    const dur = v.duration !== 'N/A' ? ` (${v.duration})` : '';
    lines.push(`- ${check} **${v.number}.** [${v.title}](${v.url})${dur}  `);
    lines.push(`  ${v.channel}${tag}`);
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const date = new Date();
  const fd = `${date.getFullYear()}${(date.getMonth()+1).toString().padStart(2,'0')}${date.getDate().toString().padStart(2,'0')}`;
  a.download = `${playlistTitle.replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf_-]/gi,'_')}_${fd}.md`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================
// CSVインポート
// ============================
async function importFromCsv(file) {
  const text = await file.text();
  const lines = text.split('\n').slice(1); // ヘッダー除外
  const tags = {};
  const watched = await loadWatched();
  let importedCount = 0;

  lines.forEach(line => {
    if (!line.trim()) return;
    // CSVパース（簡易：引用符内のカンマを考慮）
    const fields = [];
    let inQuote = false, cur = '';
    for (const ch of line) {
      if (ch === '"') { inQuote = !inQuote; }
      else if (ch === ',' && !inQuote) { fields.push(cur); cur = ''; }
      else cur += ch;
    }
    fields.push(cur);

    // 番号,タイトル,チャンネル,再生時間,URL,タグ,視聴済み
    const url = fields[4]?.trim();
    const tag = fields[5]?.trim();
    const watchedFlag = fields[6]?.trim();
    if (!url) return;
    try {
      const videoId = new URL(url).searchParams.get('v');
      if (!videoId) return;
      if (tag) tags[videoId] = tag;
      if (watchedFlag === '済み') watched[videoId] = true;
      importedCount++;
    } catch {}
  });

  // 既存タグとマージ
  await new Promise(resolve => {
    chrome.storage.local.get({ tags: {} }, data => {
      Object.assign(data.tags, tags);
      chrome.storage.local.set({ tags: data.tags, watched }, resolve);
    });
  });

  // 画面上のアイテムも即時更新
  document.querySelectorAll('.grid-item').forEach(item => {
    const videoId = item.dataset.videoId;
    if (tags[videoId]) {
      const input = item.querySelector('.tag-input');
      if (input) input.value = tags[videoId];
      if (allVideoData.has(videoId)) allVideoData.get(videoId).tag = tags[videoId];
    }
    if (watched[videoId] !== undefined) updateWatchedUI(videoId, watched[videoId]);
  });

  alert(`${importedCount} 件のデータをインポートしました。`);
}

// ============================
// プログレスバー
// ============================
function getVisibleVideoNumber() {
  const items = document.querySelectorAll('.grid-item');
  if (!items.length) return null;
  const viewportMid = window.innerHeight / 2;
  let closestNum = null, closestDist = Infinity;
  items.forEach(item => {
    if (item.style.display === 'none') return;
    const rect = item.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const itemMid = (rect.top + rect.bottom) / 2;
    const dist = Math.abs(itemMid - viewportMid);
    if (dist < closestDist) {
      closestDist = dist;
      const vid = allVideoData.get(item.dataset.videoId);
      if (vid) closestNum = vid.number;
    }
  });
  if (closestNum === null) {
    if (window.scrollY < 200) return 1;
    return allVideoData.size > 0 ? allVideoData.size : null;
  }
  return closestNum;
}

function updateProgressBar() {
  const bar = document.getElementById('ygm-progress-bar-fill');
  const label = document.getElementById('ygm-progress-label');
  if (!bar || !label) return;
  const totalLoaded = allVideoData.size;
  let totalCount = 0;
  document.querySelectorAll('yt-formatted-string').forEach(el => {
    const match = el.textContent.match(/(\d[\d,]*)\s*(本|動画|videos?)/i);
    if (match) { const n = parseInt(match[1].replace(/,/g, ''), 10); if (n > totalCount) totalCount = n; }
  });
  const domCount = document.querySelectorAll('ytd-playlist-video-renderer').length;
  const total = totalCount > 0 ? totalCount : Math.max(domCount, totalLoaded);
  const currentNum = getVisibleVideoNumber();
  const scrollPct = (currentNum && total > 0) ? Math.min(100, Math.round((currentNum / total) * 100)) : 0;
  bar.style.width = scrollPct + '%';
  label.textContent = (currentNum && total > 0) ? `# ${currentNum} / ${total} 本中 (${scrollPct}%)` :
    (totalLoaded > 0 ? `${totalLoaded} 本読み込み済み` : '読み込み中...');
}

function createProgressBar() {
  if (document.getElementById('ygm-progress-container')) return;
  const container = document.createElement('div');
  container.id = 'ygm-progress-container';
  container.innerHTML = `
    <div id="ygm-progress-track"><div id="ygm-progress-bar-fill"></div></div>
    <span id="ygm-total-duration"></span>
    <span id="ygm-progress-label">読み込み中...</span>
  `;
  document.body.appendChild(container);
  applyProgressBarTheme(isDarkMode);
  startScrollTracking();
}
function removeProgressBar() {
  const el = document.getElementById('ygm-progress-container');
  if (el) el.remove();
  stopScrollTracking();
}
function startScrollTracking() {
  stopScrollTracking();
  const handler = () => updateProgressBar();
  window.addEventListener('scroll', handler, { passive: true });
  window._ygmScrollHandler = handler;
}
function stopScrollTracking() {
  if (window._ygmScrollHandler) { window.removeEventListener('scroll', window._ygmScrollHandler); window._ygmScrollHandler = null; }
}

// ============================
// フローティングボタン群
// ============================
function createFloatingControls() {
  removeFloatingControls();
  const wrap = document.createElement('div');
  wrap.id = 'ygm-floating-controls';

  const darkBtn = document.createElement('button');
  darkBtn.id = 'ygm-darkmode-toggle';
  darkBtn.className = 'ygm-fab';
  darkBtn.title = 'ダーク/ライト切替';
  darkBtn.innerHTML = isDarkMode ? moonIcon() : sunIcon();
  darkBtn.addEventListener('click', async () => {
    const settings = await loadSettings();
    await applyDarkMode(!settings.darkMode);
  });

  const compactBtn = document.createElement('button');
  compactBtn.id = 'ygm-compact-toggle';
  compactBtn.className = 'ygm-fab' + (isCompactMode ? ' active' : '');
  compactBtn.title = isCompactMode ? '詳細モード' : 'コンパクトモード';
  compactBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`;
  compactBtn.addEventListener('click', async () => {
    const newCompact = !isCompactMode;
    applyCompactMode(newCompact);
    const settings = await loadSettings();
    await saveSettings({ ...settings, compactMode: newCompact });
  });

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'ygm-floating-toggle';
  toggleBtn.className = 'ygm-fab ygm-fab-primary';
  toggleBtn.title = '表示切替';
  toggleBtn.addEventListener('click', toggleDisplayMode);

  wrap.appendChild(darkBtn);
  wrap.appendChild(compactBtn);
  wrap.appendChild(toggleBtn);
  document.body.appendChild(wrap);
  updateFloatingToggleIcon();
  applyProgressBarTheme(isDarkMode);
}
function removeFloatingControls() {
  const el = document.getElementById('ygm-floating-controls');
  if (el) el.remove();
}
async function updateFloatingToggleIcon() {
  const btn = document.getElementById('ygm-floating-toggle');
  if (!btn) return;
  const settings = await loadSettings();
  btn.innerHTML = settings.displayMode === 'grid'
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`;
  btn.setAttribute('data-mode', settings.displayMode);
}

// ============================
// 表示切替 & 位置同期
// ============================
function getCurrentGridVideoNumber() { return getVisibleVideoNumber(); }
function getCurrentListVideoNumber() {
  const renderers = document.querySelectorAll('ytd-playlist-video-renderer');
  if (!renderers.length) return null;
  const viewportMid = window.innerHeight / 2;
  let closestNum = null, closestDist = Infinity;
  renderers.forEach((el, i) => {
    const rect = el.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const itemMid = (rect.top + rect.bottom) / 2;
    const dist = Math.abs(itemMid - viewportMid);
    if (dist < closestDist) {
      closestDist = dist;
      const idx = el.getAttribute('index');
      closestNum = idx !== null ? parseInt(idx, 10) + 1 : i + 1;
    }
  });
  return closestNum;
}
function scrollListToNumber(targetNumber) {
  if (!targetNumber) return;
  let targetEl = null;
  document.querySelectorAll('ytd-playlist-video-renderer').forEach((el, i) => {
    const idx = el.getAttribute('index');
    if (idx !== null && parseInt(idx, 10) + 1 === targetNumber) targetEl = el;
    else if (idx === null && i + 1 === targetNumber) targetEl = el;
  });
  if (targetEl) setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
}
function scrollGridToNumber(targetNumber) {
  if (!targetNumber) return;
  document.querySelectorAll('.grid-item').forEach(item => {
    const vid = allVideoData.get(item.dataset.videoId);
    if (vid && vid.number === targetNumber)
      setTimeout(() => item.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
  });
}
async function toggleDisplayMode() {
  const settings = await loadSettings();
  const newMode = settings.displayMode === 'grid' ? 'list' : 'grid';
  const currentNumber = settings.displayMode === 'grid' ? getCurrentGridVideoNumber() : getCurrentListVideoNumber();
  settings.displayMode = newMode;
  await saveSettings(settings);
  updateToggleButtonText(newMode);
  updateView(newMode);
  updateFloatingToggleIcon();
  if (newMode === 'list') setTimeout(() => scrollListToNumber(currentNumber), 400);
  if (newMode === 'grid') window._ygmScrollAfterGrid = currentNumber || null;
}

// ============================
// メイン処理
// ============================
async function initialize() {
  const targetElement = document.querySelector('#primary #contents');
  if (!targetElement) return;

  const existingContainer = document.getElementById('youtube-grid-manager-container');
  if (existingContainer) existingContainer.remove();

  const container = document.createElement('div');
  container.id = 'youtube-grid-manager-container';
  targetElement.prepend(container);

  const settings = await loadSettings();
  isDarkMode = settings.darkMode || false;
  isCompactMode = settings.compactMode || false;

  applyStyles(settings);
  await setupControls(container);
  createProgressBar();
  createFloatingControls();
  updateView(settings.displayMode);
  updateFloatingToggleIcon();
}

// ============================
// 表示モード
// ============================
function updateView(mode) {
  if (mode === 'grid') renderGridView(); else renderListView();
}
function renderGridView() {
  const container = document.getElementById('youtube-grid-manager-container');
  if (!container || document.getElementById('grid-container')) return;
  processedVideoIds.clear(); allVideoData.clear(); videoCounter = 0;
  invalidateStorageCache();
  const gridContainer = document.createElement('div');
  gridContainer.id = 'grid-container';
  container.appendChild(gridContainer);
  toggleNativeUI(false);
  toggleGridSettings(true);
  createProgressBar();
  processExistingVideos();
  observeNewVideos();
  loadSettings().then(settings => applyStyles(settings));
  if (window._ygmScrollAfterGrid) {
    const targetNum = window._ygmScrollAfterGrid;
    window._ygmScrollAfterGrid = null;
    const waitAndScroll = () => {
      const found = Array.from(allVideoData.values()).find(v => v.number === targetNum);
      if (found) scrollGridToNumber(targetNum);
      else if (allVideoData.size < targetNum) setTimeout(waitAndScroll, 300);
    };
    setTimeout(waitAndScroll, 800);
  }
}
function renderListView() {
  const gridContainer = document.getElementById('grid-container');
  if (gridContainer) gridContainer.remove();
  if (observer) { observer.disconnect(); observer = null; }
  toggleNativeUI(true);
  toggleGridSettings(false);
  removeProgressBar();
}

// ============================
// UIとイベント設定
// ============================
async function setupControls(container) {
  const settings = await loadSettings();

  container.innerHTML = `
    <div id="controls-container">
      <div class="main-controls">
        <button id="toggle-display-button" class="control-button"></button>
        <button id="csv-export-button" class="control-button">CSVエクスポート</button>
        <div id="grid-settings-wrapper">
          <input type="text" id="search-input" class="search-input" placeholder="タイトルやタグで検索...">
          <div class="slider-group">
            <label for="columns-slider">列数:</label>
            <input type="range" id="columns-slider" min="2" max="15" value="${settings.gridColumns}">
            <span id="columns-value">${settings.gridColumns}</span>
          </div>
          <span class="toggle-chip" id="unwatched-chip">未視聴のみ</span>
          <span class="toggle-chip" id="watched-chip">視聴済みのみ</span>
          <div class="duration-filter-group">
            <input type="number" id="min-duration" class="duration-input" placeholder="最短(分)" min="0">
            <span class="duration-sep">〜</span>
            <input type="number" id="max-duration" class="duration-input" placeholder="最長(分)" min="0">
          </div>
          <button id="toggle-settings-button" class="control-button control-button-secondary">設定 ▼</button>
        </div>
      </div>
      <div id="settings-panel" class="hidden">
        <div class="settings-section">
          <div class="settings-section-title">テーマカラー</div>
          <div class="color-row">
            <div class="color-picker-group"> <label>メイン背景</label> <input type="color" id="main-bg-color-picker" value="${settings.mainBgColor}"> </div>
            <div class="color-picker-group"> <label>パネル背景</label> <input type="color" id="controls-bg-color-picker" value="${settings.controlsBgColor}"> </div>
            <div class="color-picker-group"> <label>アイテム背景</label> <input type="color" id="item-bg-color-picker" value="${settings.itemBgColor}"> </div>
            <div class="color-picker-group"> <label>テキスト</label> <input type="color" id="text-color-picker" value="${settings.textColor}"> </div>
            <div class="color-picker-group"> <label>ボーダー</label> <input type="color" id="border-color-picker" value="${settings.borderColor}"> </div>
            <button id="reset-colors-button" class="control-button control-button-secondary" style="font-size:12px;padding:5px 12px;">デフォルトに戻す</button>
          </div>
        </div>
        <div class="settings-section">
          <div class="settings-section-title">タグプリセット</div>
          <div id="preset-tag-panel"></div>
        </div>
        <div class="settings-section">
          <div class="settings-section-title">データ管理</div>
          <div class="data-actions-row">
            <button id="md-export-button" class="control-button control-button-secondary">Markdownエクスポート</button>
            <label class="control-button control-button-secondary" style="cursor:pointer;">
              CSVインポート
              <input type="file" id="csv-import-input" accept=".csv" style="display:none">
            </label>
          </div>
        </div>
      </div>
    </div>
  `;

  updateToggleButtonText(settings.displayMode);

  // 表示切替
  document.getElementById('toggle-display-button').addEventListener('click', toggleDisplayMode);

  // CSVエクスポート
  document.getElementById('csv-export-button').addEventListener('click', exportToCsv);

  // 設定パネル開閉
  document.getElementById('toggle-settings-button').addEventListener('click', e => {
    const panel = document.getElementById('settings-panel');
    panel.classList.toggle('hidden');
    e.target.textContent = panel.classList.contains('hidden') ? '設定 ▼' : '設定 ▲';
    if (!panel.classList.contains('hidden')) renderPresetTagPanel();
  });

  // 検索
  document.getElementById('search-input').addEventListener('input', e => {
    activeFilters.query = e.target.value;
    applyFilters();
  });

  // 未視聴フィルター
  document.getElementById('unwatched-chip').addEventListener('click', e => {
    const chip = e.target;
    const on = !chip.classList.contains('active');
    chip.classList.toggle('active', on);
    document.getElementById('watched-chip').classList.remove('active');
    activeFilters.unwatchedOnly = on;
    activeFilters.watchedOnly = false;
    applyFilters();
  });
  document.getElementById('watched-chip').addEventListener('click', e => {
    const chip = e.target;
    const on = !chip.classList.contains('active');
    chip.classList.toggle('active', on);
    document.getElementById('unwatched-chip').classList.remove('active');
    activeFilters.watchedOnly = on;
    activeFilters.unwatchedOnly = false;
    applyFilters();
  });

  // 再生時間フィルター
  document.getElementById('min-duration').addEventListener('input', e => {
    activeFilters.minDuration = parseFloat(e.target.value) || 0;
    applyFilters();
  });
  document.getElementById('max-duration').addEventListener('input', e => {
    activeFilters.maxDuration = parseFloat(e.target.value) || 0;
    applyFilters();
  });

  // 列数スライダー
  document.getElementById('columns-slider').addEventListener('input', async e => {
    const columns = e.target.value;
    document.getElementById('columns-value').textContent = columns;
    const s = await loadSettings();
    s.gridColumns = parseInt(columns, 10);
    applyStyles(s);
    saveSettings(s);
  });

  // カラーピッカー
  const colorPickers = ['main-bg', 'controls-bg', 'item-bg', 'text', 'border'];
  const settingKeys = ['mainBgColor', 'controlsBgColor', 'itemBgColor', 'textColor', 'borderColor'];
  colorPickers.forEach((id, index) => {
    document.getElementById(`${id}-color-picker`).addEventListener('input', async e => {
      const s = await loadSettings();
      s[settingKeys[index]] = e.target.value;
      applyStyles(s);
      saveSettings(s);
    });
  });

  // デフォルトに戻す
  document.getElementById('reset-colors-button').addEventListener('click', async () => {
    const s = await loadSettings();
    const colors = isDarkMode ? DARK_COLORS : LIGHT_COLORS;
    Object.assign(s, colors);
    applyStyles(s);
    saveSettings(s);
    updateColorPickers(s);
  });

  // Markdownエクスポート
  document.getElementById('md-export-button').addEventListener('click', exportToMarkdown);

  // CSVインポート
  document.getElementById('csv-import-input').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (file) await importFromCsv(file);
    e.target.value = '';
  });
}

function updateColorPickers(settings) {
  const map = {
    'main-bg-color-picker': 'mainBgColor',
    'controls-bg-color-picker': 'controlsBgColor',
    'item-bg-color-picker': 'itemBgColor',
    'text-color-picker': 'textColor',
    'border-color-picker': 'borderColor',
  };
  Object.entries(map).forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.value = settings[key];
  });
}

function updateToggleButtonText(mode) {
  const button = document.getElementById('toggle-display-button');
  if (!button) return;
  button.textContent = mode === 'grid' ? 'リスト表示へ' : 'グリッド表示へ';
}

function toggleNativeUI(show) {
  const originalHeader = document.querySelector('ytd-playlist-header-renderer');
  const originalList = document.querySelector('ytd-playlist-video-list-renderer');
  if (show) {
    if (originalHeader) originalHeader.style.display = 'flex';
    if (originalList) originalList.classList.remove('youtube-grid-manager-hidden-list');
  } else {
    if (originalHeader) originalHeader.style.display = 'none';
    if (originalList) originalList.classList.add('youtube-grid-manager-hidden-list');
  }
}

function toggleGridSettings(show) {
  const wrapper = document.getElementById('grid-settings-wrapper');
  const csvBtn = document.getElementById('csv-export-button');
  if (wrapper && csvBtn) {
    wrapper.style.display = show ? 'flex' : 'none';
    csvBtn.style.display = show ? 'inline-block' : 'none';
    if (show) {
      const s = document.getElementById('search-input');
      if (s) s.value = '';
      activeFilters = { query: '', watchedOnly: false, unwatchedOnly: false, minDuration: 0, maxDuration: 0 };
      document.querySelectorAll('.grid-item').forEach(item => item.style.display = '');
    }
  }
}

// ============================
// 設定管理
// ============================
function loadSettings() {
  return new Promise(resolve => {
    chrome.storage.local.get({ settings: DEFAULT_SETTINGS }, data => { resolve({ ...DEFAULT_SETTINGS, ...data.settings }); });
  });
}
function saveSettings(settings) {
  return new Promise(resolve => { chrome.storage.local.set({ settings }, resolve); });
}

// ============================
// 動画データ処理
// ============================

// ストレージキャッシュ（processExistingVideosで一括取得、observeで追加時も使いまわす）
let _storageCache = null;
function invalidateStorageCache() { _storageCache = null; }
function getStorageCache() {
  if (_storageCache) return Promise.resolve(_storageCache);
  return new Promise(resolve => {
    chrome.storage.local.get({ tags: {}, watched: {} }, data => {
      _storageCache = data;
      resolve(_storageCache);
    });
  });
}

async function processExistingVideos() {
  // まとめて1回だけストレージを読む
  _storageCache = null;
  await getStorageCache();
  const videoElements = document.querySelectorAll('ytd-playlist-video-renderer');
  videoElements.forEach(videoEl => addVideoToGrid(videoEl));
}

async function addVideoToGrid(videoEl) {
  try {
    const titleEl = videoEl.querySelector('#video-title');
    if (!titleEl) return;
    const url = 'https://www.youtube.com' + titleEl.getAttribute('href');
    const videoId = new URL(url).searchParams.get('v');
    if (!videoId || processedVideoIds.has(videoId)) return;

    processedVideoIds.add(videoId);
    videoCounter++;

    const channelEl = videoEl.querySelector('ytd-channel-name a');
    const timeEl = videoEl.querySelector('#time-status span');
    const thumbnailSrc = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const video = {
      id: videoId, number: videoCounter,
      title: titleEl.textContent.trim(),
      channel: channelEl ? channelEl.textContent.trim() : 'N/A',
      duration: timeEl ? timeEl.textContent.trim() : 'N/A',
      url, thumbnail: thumbnailSrc,
    };

    const storageData = await getStorageCache();
    const savedTag = storageData.tags[videoId] || '';
    const isWatched = !!storageData.watched[videoId];
    video.tag = savedTag;
    allVideoData.set(videoId, video);

    const gridItem = document.createElement('div');
    gridItem.className = 'grid-item' + (isWatched ? ' watched' : '');
    gridItem.dataset.videoId = videoId;

    gridItem.innerHTML = `
      <a href="${video.url}" target="_blank">
        <span class="video-number">${video.number}</span>
        ${video.duration !== 'N/A' ? `<span class="video-duration" style="bottom:${isCompactMode ? '6px' : '36px'}">${video.duration}</span>` : ''}
        <img src="${video.thumbnail}" class="grid-thumbnail" loading="lazy">
        <div class="video-info-tooltip">
          <p class="tooltip-title">${video.title}</p>
          <p class="tooltip-channel">${video.channel}</p>
          ${video.duration !== 'N/A' ? `<p class="tooltip-duration">⏱ ${video.duration}</p>` : ''}
        </div>
      </a>
      <button class="watched-btn" title="${isWatched ? '視聴済み（クリックで解除）' : '未視聴'}">
        ${isWatched ? watchedOnIcon() : watchedOffIcon()}
      </button>
      <input type="text" class="tag-input" value="${savedTag}" placeholder="タグ..." style="display:${isCompactMode ? 'none' : ''}">
    `;

    const gridContainer = document.getElementById('grid-container');
    if (gridContainer) gridContainer.appendChild(gridItem);

    gridItem.querySelector('.watched-btn').addEventListener('click', async e => {
      e.preventDefault();
      const nowWatched = await toggleWatched(videoId);
      if (activeFilters.watchedOnly && !nowWatched) gridItem.style.display = 'none';
      if (activeFilters.unwatchedOnly && nowWatched) gridItem.style.display = 'none';
    });

    gridItem.querySelector('.tag-input').addEventListener('input', e => {
      const newTag = e.target.value;
      saveTag(videoId, newTag);
      if (allVideoData.has(videoId)) allVideoData.get(videoId).tag = newTag;
      if (activeFilters.query) applyFilters();
    });

    updateProgressBar();
    updateTotalDuration();

  } catch (error) {
    console.error('動画追加エラー:', error, videoEl);
  }
}

function saveTag(videoId, tagValue) {
  chrome.storage.local.get({ tags: {} }, data => {
    data.tags[videoId] = tagValue;
    chrome.storage.local.set({ tags: data.tags });
    // キャッシュも更新
    if (_storageCache) _storageCache.tags[videoId] = tagValue;
  });
}

function observeNewVideos() {
  const targetNode = document.querySelector('#contents.ytd-playlist-video-list-renderer');
  if (!targetNode) return;
  observer = new MutationObserver(mutationsList => {
    for (const mutation of mutationsList) {
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach(node => {
          if (node.nodeName === 'YTD-PLAYLIST-VIDEO-RENDERER') addVideoToGrid(node);
        });
      }
    }
  });
  observer.observe(targetNode, { childList: true });
}

// ============================
// CSVエクスポート
// ============================
function escapeCsvField(field) {
  const str = String(field || '');
  if (str.includes('"') || str.includes(',') || str.includes('\n')) return `"${str.replace(/"/g, '""')}"`;
  return str;
}
async function exportToCsv() {
  if (allVideoData.size === 0) { alert('エクスポートする動画がありません。'); return; }
  const watched = await loadWatched();
  const header = ['番号', 'タイトル', 'チャンネル名', '再生時間', 'URL', 'タグ', '視聴済み'];
  const rows = [header.map(escapeCsvField).join(',')];
  Array.from(allVideoData.values()).sort((a, b) => a.number - b.number).forEach(v => {
    rows.push([v.number, v.title, v.channel, v.duration, v.url, v.tag, watched[v.id] ? '済み' : ''].map(escapeCsvField).join(','));
  });
  const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  let title = 'youtube-playlist';
  const el = document.querySelector('yt-formatted-string.ytd-playlist-header-renderer a');
  if (el) title = el.textContent.trim().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf_-]/gi, '_');
  const date = new Date();
  const fd = `${date.getFullYear()}${(date.getMonth()+1).toString().padStart(2,'0')}${date.getDate().toString().padStart(2,'0')}`;
  a.download = `${title}_${fd}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================
// 実行ロジック (SPA対策)
// ============================
function initialLoad() { setTimeout(initialize, 1500); }
if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', initialLoad); } else { initialLoad(); }

window.addEventListener('yt-navigate-finish', () => {
  if (window.location.href.includes('/playlist?list=')) {
    setTimeout(initialize, 500);
  } else {
    const c = document.getElementById('youtube-grid-manager-container');
    if (c) c.remove();
    toggleNativeUI(true);
    if (observer) observer.disconnect();
    removeProgressBar();
    removeFloatingControls();
  }
});
