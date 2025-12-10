const overlay = document.getElementById('overlay');
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const filePreviewSection = document.getElementById('filePreviewSection');
const fileList = document.getElementById('fileList');

let allData = [];
let filteredData = [];
let sortColumn = null;
let sortAsc = true;
let loadedCount = 0;
const loadBatch = 20;

// ========== 状態管理層 ==========
let selectedFiles = []; // { file, id, status, error, progress }
const FILE_VALIDATION = {
  maxSize: 10 * 1024 * 1024,
  allowedExtensions: ['.csv'],
  maxFiles: 10
};

// ========== イベントリスナー ==========
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
  e.dataTransfer.dropEffect = 'copy';
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  handleFileSelection(Array.from(e.dataTransfer.files));
});

fileInput.addEventListener('change', (e) => {
  handleFileSelection(Array.from(e.target.files));
});

// ========== ファイル選択ハンドラー ==========
function handleFileSelection(files) {
  if (selectedFiles.length + files.length > FILE_VALIDATION.maxFiles) {
    alert(`一度にアップロードできるファイルは${FILE_VALIDATION.maxFiles}個までです`);
    return;
  }

  files.forEach(file => {
    const validation = validateFile(file);
    selectedFiles.push({
      file: file,
      id: generateFileId(),
      status: validation.valid ? 'pending' : 'error',
      error: validation.valid ? null : validation.error,
      progress: 0
    });
  });

  updateFileListDisplay();
  fileInput.value = '';
}

// ========== ファイルバリデーション ==========
function validateFile(file) {
  const ext = '.' + file.name.split('.').pop().toLowerCase();

  if (!FILE_VALIDATION.allowedExtensions.includes(ext)) {
    return { valid: false, error: `CSV形式のみ（${ext}は不可）` };
  }

  if (file.size > FILE_VALIDATION.maxSize) {
    return { valid: false, error: `ファイルサイズが大きすぎます（最大${FILE_VALIDATION.maxSize / 1024 / 1024}MB）` };
  }

  if (file.size === 0) {
    return { valid: false, error: 'ファイルが空です' };
  }

  return { valid: true };
}

// ========== アップロード ==========
async function uploadAllFiles() {
  const pendingFiles = selectedFiles.filter(f => f.status === 'pending');

  if (pendingFiles.length === 0) {
    alert('アップロード可能なファイルがありません');
    return;
  }

  overlay.style.display = 'flex';

  for (let fileObj of pendingFiles) {
    await uploadSingleFile(fileObj);
  }

  // アップロード後、成功したファイルをプレビューから削除
  selectedFiles = selectedFiles.filter(f => f.status !== 'uploaded');
  updateFileListDisplay();

  overlay.style.display = 'none';

  // 成功した場合はテーブルを再読み込み
  loadData(true);
}

async function uploadSingleFile(fileObj) {
  fileObj.status = 'uploading';
  fileObj.progress = 0;
  updateFileListDisplay();

  try {
    const arrayBuffer = await fileObj.file.arrayBuffer();
    const base64Content = btoa(
      new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
    );

    fileObj.progress = 30;
    updateFileListDisplay();

    const res = await fetch(
      "https://f5ax0uwq48.execute-api.ap-northeast-1.amazonaws.com/upload",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_name: fileObj.file.name, file_content: base64Content })
      }
    );

    fileObj.progress = 70;
    updateFileListDisplay();

    const result = await res.json();

    if (res.ok) {
      fileObj.status = 'uploaded';
      fileObj.progress = 100;
    } else {
      fileObj.status = 'error';
      fileObj.error = result.message || 'アップロード失敗';
    }

  } catch (err) {
    fileObj.status = 'error';
    fileObj.error = err.message;
  }

  updateFileListDisplay();
}

// ファイルプレビュー更新
function updateFileListDisplay() {
  if (selectedFiles.length === 0) {
    filePreviewSection.style.display = 'none';
    return;
  }

  filePreviewSection.style.display = 'block';
  fileList.innerHTML = '';

  selectedFiles.forEach((fileObj, index) => {
    const li = document.createElement('li');
    li.className = `file-item ${fileObj.status}`;

    const statusText = {
      'pending': '待機中',
      'uploading': 'アップロード中...',
      'uploaded': 'アップロード済 ✔︎',
      'error': 'エラー ✕'
    };
    const statusClass = `status-${fileObj.status}`;

    li.innerHTML = `
      <div class="file-info">
        <div class="file-name">${fileObj.file.name}</div>
        <div class="file-details">
          サイズ: ${formatFileSize(fileObj.file.size)} | 最終更新: ${new Date(fileObj.file.lastModified).toLocaleString('ja-JP')}
        </div>
        ${fileObj.error ? `<div style="color:#222; font-size:12px; margin-top:5px;">⚠️ ${fileObj.error}</div>` : ''}
        ${fileObj.status === 'uploading' ? `<div class="progress-bar"><div class="progress-fill" style="width:${fileObj.progress}%"></div></div>` : ''}
      </div>
      <div class="file-status">
        <span class="status-badge ${statusClass}">${statusText[fileObj.status]}</span>
        ${fileObj.status !== 'uploading' ? `<button class="file-remove" onclick="removeFile(${index})">削除</button>` : ''}
      </div>
    `;

    fileList.appendChild(li);
  });
}

// ファイル削除
function removeFile(index) {
  selectedFiles.splice(index, 1);
  updateFileListDisplay();
}

// 全削除
function clearAllFiles() {
  if (selectedFiles.length === 0) {
    alert('削除するファイルがありません');
    return;
  }
  if (confirm('すべてのファイルをクリアしますか？')) {
    selectedFiles = [];
    updateFileListDisplay();
  }
}

// ファイルID生成
function generateFileId() {
  return Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

// ファイルサイズ整形
function formatFileSize(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}


// ========== データ読み込み ==========
async function loadData(reset = false) {
  if (reset) {
    loadedCount = 0;
    allData = [];
    filteredData = [];
    document.querySelector('#csv-table tbody').innerHTML = '';
  }

  try {
    const response = await fetch('https://yhlsocdqw4.execute-api.ap-northeast-1.amazonaws.com/dev/list');

    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

    let data = await response.json();

    if (data.body) data = typeof data.body === 'string' ? JSON.parse(data.body) : data.body;

    let items = Array.isArray(data) ? data : (data.Items ? data.Items : []);

    if (!Array.isArray(items)) throw new Error('データ形式が正しくありません');

    allData = items.map(item => ({ rowNumber: item.rowNumber, fileId: item.fileId, ...item.data }));
    filteredData = [...allData];

    loadMoreRows();

  } catch (err) {
    console.error('データ取得エラー:', err);
    alert('データの読み込みに失敗しました: ' + err.message);
  }
}

// ========== 無限スクロール ==========
function loadMoreRows() {
  const tbody = document.querySelector('#csv-table tbody');
  const nextBatch = filteredData.slice(loadedCount, loadedCount + loadBatch);

  nextBatch.forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.rowNumber || ''}</td>
      <td>${row.fileId || ''}</td>
      <td>${row.UserId || ''}</td>
      <td>${row.Operator || ''}</td>
      <td>${row.Enabled || ''}</td>
      <td>${row.ExpirationDate || ''}</td>
    `;
    tr.addEventListener('click', () => showDetail(row));
    tbody.appendChild(tr);
  });

  loadedCount += nextBatch.length;
}

window.addEventListener('scroll', () => {
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 50) {
    loadMoreRows();
  }
});

// ========== モーダル ==========
function showDetail(row) {
  document.getElementById('modalContent').textContent = JSON.stringify(row, null, 2);
  document.getElementById('detailModal').style.display = 'flex';
}

function closeModal() {
  document.getElementById('detailModal').style.display = 'none';
}

// ========== ソート ==========
document.querySelectorAll('#csv-table th').forEach(th => {
  th.addEventListener('click', () => {
    const col = th.dataset.column;

    if (sortColumn === col) {
      sortAsc = !sortAsc;
    } else {
      sortColumn = col;
      sortAsc = true;
    }

    filteredData.sort((a, b) => {
      const valA = (a[col] || '').toString().toLowerCase();
      const valB = (b[col] || '').toString().toLowerCase();
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });

    document.querySelector('#csv-table tbody').innerHTML = '';
    loadedCount = 0;
    loadMoreRows();
  });
});

// ========== 検索 ==========
function applySearch() {
  const keyword = document.getElementById('searchInput').value.toLowerCase();

  filteredData = allData.filter(row =>
    (row.UserId || '').toLowerCase().includes(keyword) ||
    (row.fileId || '').toLowerCase().includes(keyword)
  );

  document.querySelector('#csv-table tbody').innerHTML = '';
  loadedCount = 0;
  loadMoreRows();
}

// 初期読み込み
loadData();
