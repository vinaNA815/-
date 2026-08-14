/* ===== 基建财务工作台 - 主逻辑 ===== */
(function () {
  'use strict';

  /* ---------- 工具函数 ---------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function formatDate(d) {
    const dt = d instanceof Date ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function todayStr() {
    return formatDate(new Date());
  }

  function dateSeed(dateStr) {
    let hash = 0;
    const s = String(dateStr);
    for (let i = 0; i < s.length; i++) {
      hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
  }

  /* 确定性洗牌 —— 同一天总是同样的顺序 */
  function seededShuffle(arr, seed) {
    const a = arr.slice();
    let s = seed;
    for (let i = a.length - 1; i > 0; i--) {
      s = (s * 16807 + 0) % 2147483647;
      const j = s % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- localStorage 封装 ---------- */
  const STORE_KEY_BM = 'fw_bookmarks';
  const STORE_KEY_FAV = 'fw_favorites';

  function loadBookmarks() {
    try {
      const raw = localStorage.getItem(STORE_KEY_BM);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return DEFAULT_BOOKMARKS.slice();
  }

  function saveBookmarks(list) {
    localStorage.setItem(STORE_KEY_BM, JSON.stringify(list));
  }

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(STORE_KEY_FAV);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return [];
  }

  function saveFavorites(list) {
    localStorage.setItem(STORE_KEY_FAV, JSON.stringify(list));
  }

  /* ---------- 状态 ---------- */
  let bookmarks = loadBookmarks();
  let favorites = loadFavorites();
  let currentDailyItems = [];
  let currentDetailItem = null;

  /* ---------- Toast ---------- */
  function showToast(msg) {
    let t = document.querySelector('.toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ========== 渲染：书签 ========== */
  function renderBookmarks() {
    const grid = $('#bookmarksGrid');
    grid.innerHTML = '';
    bookmarks.forEach((bm) => {
      const card = document.createElement('a');
      card.className = 'bookmark-card';
      card.href = bm.url;
      card.target = '_blank';
      card.rel = 'noopener';
      card.innerHTML = `
        <span class="bm-icon">${bm.icon || '🔗'}</span>
        <div class="bm-info">
          <div class="bm-name">${bm.name}</div>
          <div class="bm-cat">${bm.category}</div>
        </div>
        <button class="bm-del" data-id="${bm.id}" title="删除">✕</button>
      `;
      grid.appendChild(card);
    });

    /* 删除按钮事件 */
    grid.querySelectorAll('.bm-del').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.dataset.id;
        if (confirm('确认删除该书签？')) {
          bookmarks = bookmarks.filter((b) => b.id !== id);
          saveBookmarks(bookmarks);
          renderBookmarks();
          showToast('书签已删除');
        }
      });
    });
  }

  /* ========== 渲染：每日讯息 ========== */
  function getDailyItems(date, count) {
    const seed = dateSeed(date);
    const shuffled = seededShuffle(CONTENT_POOL, seed);
    return shuffled.slice(0, count);
  }

  function renderDailyCards() {
    const today = todayStr();
    currentDailyItems = getDailyItems(today, 5);
    const container = $('#dailyCards');
    container.innerHTML = '';

    $('#dailyDateLabel').textContent = today;

    currentDailyItems.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'daily-card';
      const isFav = favorites.some((f) => f.id === item.id);
      card.innerHTML = `
        <span class="card-cat cat-${item.category}">${item.category}</span>
        <div class="card-title">${item.title}</div>
        <div class="card-summary">${item.summary}</div>
        <div class="card-footer">
          <span class="card-source">来源：${item.source} · ${item.date}</span>
          <button class="card-fav ${isFav ? 'faved' : ''}" data-idx="${idx}" title="收藏">
            ${isFav ? '★' : '☆'}
          </button>
        </div>
      `;
      /* 点击卡片查看详情 */
      card.addEventListener('click', (e) => {
        if (e.target.closest('.card-fav')) return;
        openDetail(item);
      });
      container.appendChild(card);
    });

    /* 收藏按钮 */
    container.querySelectorAll('.card-fav').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.idx);
        toggleFavorite(currentDailyItems[idx]);
        btn.classList.toggle('faved');
        btn.textContent = btn.classList.contains('faved') ? '★' : '☆';
      });
    });
  }

  /* ========== 收藏 ========== */
  function toggleFavorite(item) {
    const exists = favorites.some((f) => f.id === item.id);
    if (exists) {
      favorites = favorites.filter((f) => f.id !== item.id);
      showToast('已取消收藏');
    } else {
      favorites.push({
        id: item.id,
        title: item.title,
        category: item.category,
        source: item.source,
        date: item.date,
      });
      showToast('已收藏');
    }
    saveFavorites(favorites);
    renderFavorites();
  }

  function renderFavorites() {
    const section = $('#favoritesSection');
    const list = $('#favoritesList');
    if (favorites.length === 0) {
      section.style.display = 'none';
      return;
    }
    section.style.display = '';
    list.innerHTML = '';
    favorites.forEach((fav) => {
      const el = document.createElement('div');
      el.className = 'fav-item';
      el.innerHTML = `
        <div class="fav-text" data-id="${fav.id}">
          <div class="fav-title">${fav.title}</div>
          <div class="fav-meta">${fav.category} · ${fav.source} · ${fav.date}</div>
        </div>
        <button class="fav-del" data-id="${fav.id}" title="取消收藏">✕</button>
      `;
      list.appendChild(el);
    });

    list.querySelectorAll('.fav-text').forEach((el) => {
      el.addEventListener('click', () => {
        const item = CONTENT_POOL.find((c) => c.id === el.dataset.id);
        if (item) openDetail(item);
      });
    });

    list.querySelectorAll('.fav-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        favorites = favorites.filter((f) => f.id !== btn.dataset.id);
        saveFavorites(favorites);
        renderFavorites();
        renderDailyCards();
        showToast('已取消收藏');
      });
    });
  }

  /* ========== 详情弹窗 ========== */
  function openDetail(item) {
    currentDetailItem = item;
    $('#detailTitle').textContent = item.title;
    const isFav = favorites.some((f) => f.id === item.id);
    $('#btnFavItem').textContent = isFav ? '★ 已收藏' : '☆ 收藏';
    $('#btnSourceLink').style.display = item.url ? '' : 'none';
    if (item.url) $('#btnSourceLink').href = item.url;

    $('#detailBody').innerHTML = `
      <span class="detail-cat-badge cat-${item.category}">${item.category}</span>
      <div class="detail-content">${item.content}</div>
      <div class="detail-meta">来源：${item.source} · 日期：${item.date}</div>
    `;
    $('#detailModal').style.display = '';
  }

  function closeDetail() {
    $('#detailModal').style.display = 'none';
    currentDetailItem = null;
  }

  /* ========== 搜索 ========== */
  function doSearch(keyword) {
    const kw = keyword.trim().toLowerCase();
    if (!kw) {
      $('#searchResults').style.display = 'none';
      return;
    }
    const results = CONTENT_POOL.filter((item) => {
      return (
        item.title.toLowerCase().includes(kw) ||
        item.summary.toLowerCase().includes(kw) ||
        item.content.toLowerCase().includes(kw) ||
        item.category.toLowerCase().includes(kw) ||
        item.source.toLowerCase().includes(kw)
      );
    });

    const section = $('#searchResults');
    const list = $('#searchResultsList');
    section.style.display = '';
    list.innerHTML = '';

    if (results.length === 0) {
      list.innerHTML = '<p style="text-align:center;color:#999;padding:30px;">未找到相关内容</p>';
      return;
    }

    results.forEach((item) => {
      const el = document.createElement('div');
      el.className = 'result-item';
      el.innerHTML = `
        <div class="ri-title"><span class="ri-cat">[${item.category}]</span>${item.title}</div>
        <div class="ri-summary">${item.summary}</div>
      `;
      el.addEventListener('click', () => openDetail(item));
      list.appendChild(el);
    });
  }

  /* ========== PDF 导出 ========== */
  function exportPDF() {
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const today = todayStr();
      const pageW = doc.internal.pageSize.getWidth();
      let y = 20;

      /* 标题 */
      doc.setFontSize(18);
      doc.setTextColor(26, 115, 232);
      doc.text('Jian Ji Cai Wu Gong Zuo Tai', pageW / 2, y, { align: 'center' });
      y += 8;
      doc.setFontSize(12);
      doc.setTextColor(100);
      doc.text('Daily Finance Workbench Report', pageW / 2, y, { align: 'center' });
      y += 6;
      doc.setFontSize(10);
      doc.text(`Date: ${today}`, pageW / 2, y, { align: 'center' });
      y += 10;

      /* 分隔线 */
      doc.setDrawColor(26, 115, 232);
      doc.setLineWidth(0.5);
      doc.line(15, y, pageW - 15, y);
      y += 8;

      /* 每日讯息 */
      const items = currentDailyItems.length ? currentDailyItems : getDailyItems(today, 5);

      items.forEach((item, idx) => {
        /* 检查页面空间 */
        if (y > 250) {
          doc.addPage();
          y = 20;
        }

        /* 序号 + 分类 */
        doc.setFontSize(11);
        doc.setTextColor(26, 115, 232);
        doc.text(`${idx + 1}. [${item.category}]`, 15, y);
        y += 6;

        /* 标题 */
        doc.setFontSize(12);
        doc.setTextColor(32, 33, 36);
        const titleLines = doc.splitTextToSize(item.title, pageW - 30);
        doc.text(titleLines, 15, y);
        y += titleLines.length * 6;

        /* 摘要 */
        doc.setFontSize(9);
        doc.setTextColor(95, 99, 104);
        const summaryLines = doc.splitTextToSize(item.summary, pageW - 30);
        doc.text(summaryLines, 15, y);
        y += summaryLines.length * 5 + 2;

        /* 来源 */
        doc.setFontSize(8);
        doc.text(`Source: ${item.source}  Date: ${item.date}`, 15, y);
        y += 10;
      });

      /* 书签页 */
      if (y > 220) {
        doc.addPage();
        y = 20;
      }
      y += 5;
      doc.setDrawColor(200);
      doc.setLineWidth(0.3);
      doc.line(15, y, pageW - 15, y);
      y += 8;

      doc.setFontSize(14);
      doc.setTextColor(26, 115, 232);
      doc.text('Bookmarks', pageW / 2, y, { align: 'center' });
      y += 10;

      bookmarks.forEach((bm) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.setFontSize(9);
        doc.setTextColor(32, 33, 36);
        doc.text(`${bm.icon || ''} ${bm.name} [${bm.category}]`, 18, y);
        doc.setTextColor(95, 99, 104);
        doc.setFontSize(7);
        doc.text(bm.url, 18, y + 4);
        y += 10;
      });

      /* 页脚 */
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(7);
        doc.setTextColor(150);
        doc.text(
          `Finance Workbench - ${today} - Page ${i}/${pageCount}`,
          pageW / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'center' }
        );
      }

      doc.save(`finance-workbench-${today}.pdf`);
      showToast('PDF 导出成功');
    } catch (err) {
      console.error(err);
      showToast('PDF 导出失败，请重试');
    }
  }

  /* ========== 事件绑定 ========== */
  function bindEvents() {
    /* 日期显示 */
    $('#todayDate').textContent = todayStr();

    /* 刷新 */
    $('#btnRefresh').addEventListener('click', () => {
      renderDailyCards();
      showToast('已更新今日讯息');
    });

    /* PDF 导出 */
    $('#btnExportPDF').addEventListener('click', exportPDF);

    /* 搜索 */
    const searchInput = $('#searchInput');
    const searchClear = $('#searchClear');
    let searchTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchClear.style.display = searchInput.value ? '' : 'none';
      searchTimer = setTimeout(() => doSearch(searchInput.value), 300);
    });
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      searchClear.style.display = 'none';
      $('#searchResults').style.display = 'none';
    });

    /* 搜索标签 */
    $$('.tag').forEach((tag) => {
      tag.addEventListener('click', () => {
        searchInput.value = tag.dataset.kw;
        searchClear.style.display = '';
        doSearch(tag.dataset.kw);
      });
    });

    /* 关闭搜索 */
    $('#btnCloseSearch').addEventListener('click', () => {
      $('#searchResults').style.display = 'none';
      searchInput.value = '';
      searchClear.style.display = 'none';
    });

    /* 添加书签弹窗 */
    $('#btnAddBookmark').addEventListener('click', () => {
      $('#bookmarkModal').style.display = '';
    });
    $('#btnCloseModal').addEventListener('click', () => {
      $('#bookmarkModal').style.display = 'none';
    });
    $('#btnCancelBm').addEventListener('click', () => {
      $('#bookmarkModal').style.display = 'none';
    });
    $('#btnSaveBm').addEventListener('click', () => {
      const name = $('#bmName').value.trim();
      let url = $('#bmUrl').value.trim();
      const icon = $('#bmIcon').value.trim() || '🔗';
      const category = $('#bmCategory').value;

      if (!name) { showToast('请填写名称'); return; }
      if (!url) { showToast('请填写网址'); return; }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

      const newBm = {
        id: 'bm_' + Date.now(),
        name, url, icon, category,
      };
      bookmarks.push(newBm);
      saveBookmarks(bookmarks);
      renderBookmarks();

      /* 清空表单 */
      $('#bmName').value = '';
      $('#bmUrl').value = '';
      $('#bmIcon').value = '';
      $('#bookmarkModal').style.display = 'none';
      showToast('书签已添加');
    });

    /* 点击遮罩关闭弹窗 */
    $('#bookmarkModal').addEventListener('click', (e) => {
      if (e.target === $('#bookmarkModal')) $('#bookmarkModal').style.display = 'none';
    });
    $('#detailModal').addEventListener('click', (e) => {
      if (e.target === $('#detailModal')) closeDetail();
    });

    /* 详情弹窗按钮 */
    $('#btnCloseDetail').addEventListener('click', closeDetail);
    $('#btnFavItem').addEventListener('click', () => {
      if (currentDetailItem) {
        toggleFavorite(currentDetailItem);
        const isFav = favorites.some((f) => f.id === currentDetailItem.id);
        $('#btnFavItem').textContent = isFav ? '★ 已收藏' : '☆ 收藏';
        renderDailyCards();
      }
    });

    /* 清空收藏 */
    $('#btnClearFav').addEventListener('click', () => {
      if (confirm('确认清空所有收藏？')) {
        favorites = [];
        saveFavorites(favorites);
        renderFavorites();
        renderDailyCards();
        showToast('收藏已清空');
      }
    });

    /* 键盘快捷键 */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $('#bookmarkModal').style.display = 'none';
        closeDetail();
      }
    });
  }

  /* ========== 初始化 ========== */
  function init() {
    renderBookmarks();
    renderDailyCards();
    renderFavorites();
    bindEvents();
  }

  /* DOM Ready */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
