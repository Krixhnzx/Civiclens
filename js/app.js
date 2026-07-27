// ===== APP STATE =====
const App = {
  currentPage: 'home',
  currentTheme: 'light',
  reportStep: 1,
  reportData: {},
  selectedCategory: null,
  selectedPriority: null,
  isRecording: false,
  mapSelectedPin: null,

  init() {
    DB.init();
    this.currentTheme = DB.getTheme();
    this.applyTheme(this.currentTheme);
    this.initNav();
    this.renderHome();
    this.renderMap();
    this.renderActivity();
    this.renderProfile();
    this.initReport();
    this.initStoryViewer();
    this.initAIFab();
    this.initToast();
    // Nav to home
    this.navigate('home');
  },

  applyTheme(theme) {
    const doc = document.documentElement;
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      doc.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
      doc.setAttribute('data-theme', theme);
    }
    this.currentTheme = theme;
    DB.set(DB.KEYS.THEME, theme);
    // Update theme switcher
    document.querySelectorAll('.theme-opt').forEach(el => {
      el.classList.toggle('active', el.dataset.theme === theme);
    });
  },

  navigate(page) {
    this.currentPage = page;
    document.querySelectorAll('.page').forEach(p => {
      p.classList.toggle('active', p.id === `page-${page}`);
    });
    document.querySelectorAll('.nav-item').forEach(n => {
      n.classList.toggle('active', n.dataset.page === page);
    });
    const navCenter = document.getElementById('nav-center');
    if (navCenter) navCenter.classList.toggle('active', page === 'report');
  },

  initNav() {
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
      item.addEventListener('click', () => this.navigate(item.dataset.page));
    });
    const navCenter = document.getElementById('nav-center');
    if (navCenter) navCenter.addEventListener('click', () => this.navigate('report'));
  },

  showToast(msg, emoji = '✅') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.innerHTML = `<span>${emoji}</span> ${msg}`;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  },

  initToast() {
    const t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.getElementById('app').appendChild(t);
  },

  // ===== HOME PAGE =====
  renderHome() {
    const reports = DB.getReports();
    const likes = DB.getLikes();
    const bookmarks = DB.getBookmarks();

    // Stories
    this.renderStories();

    // AI suggestion
    const aiCard = document.getElementById('ai-suggestion');
    if (aiCard) {
      const s = AI_SUGGESTIONS[Math.floor(Math.random() * AI_SUGGESTIONS.length)];
      aiCard.innerHTML = `
        <div class="ai-icon">${s.emoji}</div>
        <div class="ai-content">
          <div class="ai-label">✦ AI Insight</div>
          <div class="ai-text">${s.text}</div>
        </div>
      `;
    }

    // Trending feed
    const trending = reports.filter(r => r.trending);
    const feedEl = document.getElementById('trending-feed');
    if (feedEl) {
      feedEl.innerHTML = trending.map(r => this.buildCard(r, likes, bookmarks)).join('');
      this.attachCardEvents(feedEl);
    }

    // Nearby (horizontal)
    const nearbyEl = document.getElementById('nearby-feed');
    if (nearbyEl) {
      nearbyEl.innerHTML = reports.map(r => this.buildHorizCard(r)).join('');
    }
  },

  renderStories() {
    const el = document.getElementById('stories-scroll');
    if (!el) return;
    el.innerHTML = STORIES_DATA.map(s => {
      if (s.isAdd) return `
        <div class="story-item story-add" onclick="App.navigate('report')">
          <div class="story-ring viewed">
            <div class="story-avatar" style="font-size:24px;background:var(--bg-tertiary)">+</div>
          </div>
          <span class="story-label">Report</span>
        </div>`;
      return `
        <div class="story-item" onclick="App.openStory('${s.id}')">
          <div class="story-ring ${s.viewed ? 'viewed' : ''}">
            <div class="story-avatar" style="background:linear-gradient(135deg,var(--accent),var(--accent-2));color:white;font-family:'Syne',sans-serif;font-weight:700;font-size:16px">
              ${s.avatar.length <= 2 ? s.avatar : s.avatar[0]}
            </div>
          </div>
          <span class="story-label">${s.user}</span>
        </div>`;
    }).join('');
  },

  buildCard(r, likes, bookmarks) {
    const liked = likes.includes(r.id);
    const bookmarked = bookmarks.includes(r.id);
    return `
    <div class="feed-card" onclick="App.openReportDetail('${r.id}')">
      <div class="card-image-placeholder" style="background:${this.categoryGradient(r.category)}">
        <span style="font-size:52px">${r.emoji}</span>
        <div class="card-badge">${this.categoryLabel(r.category)}</div>
        <div class="card-status status-${r.status}">${this.statusLabel(r.status)}</div>
      </div>
      <div class="card-body">
        <h3 class="card-title">${r.title}</h3>
        <p class="card-desc">${r.desc}</p>
        <div class="card-meta">
          <svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          ${r.location}
          <span style="margin-left:auto;display:flex;align-items:center;gap:4px">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${r.time}
          </span>
        </div>
        <div class="card-footer">
          <div class="card-author">
            <div class="author-avatar">${r.author.avatar}</div>
            <span class="author-name">${r.author.name}</span>
          </div>
          <div class="card-actions">
            <button class="action-btn ${liked ? 'liked' : ''}" onclick="event.stopPropagation();App.toggleLike('${r.id}',this)" data-id="${r.id}">
              <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              <span class="vote-count">${r.votes}</span>
            </button>
            <button class="action-btn" onclick="event.stopPropagation();App.openComments('${r.id}')">
              <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              <span>${r.comments.length}</span>
            </button>
            <button class="action-btn ${bookmarked ? 'bookmarked' : ''}" onclick="event.stopPropagation();App.toggleBookmark('${r.id}',this)" data-id="${r.id}">
              <svg viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            </button>
          </div>
        </div>
      </div>
    </div>`;
  },

  buildHorizCard(r) {
    return `
    <div class="horiz-card" onclick="App.openReportDetail('${r.id}')">
      <div class="card-image-placeholder" style="background:${this.categoryGradient(r.category)};height:130px">
        <span style="font-size:36px">${r.emoji}</span>
        <div class="card-status status-${r.status}" style="bottom:8px;top:auto;right:8px">${this.statusLabel(r.status)}</div>
      </div>
      <div class="horiz-body">
        <div class="horiz-title">${r.title}</div>
        <div class="horiz-meta">${r.location} · ${r.votes} votes</div>
      </div>
    </div>`;
  },

  attachCardEvents(container) {
    // Cards already have onclick attributes
  },

  categoryGradient(cat) {
    const g = {
      road: 'linear-gradient(135deg,#1a1830,#2d2b52)',
      lighting: 'linear-gradient(135deg,#1a2a1a,#2d5230)',
      waste: 'linear-gradient(135deg,#2a1a10,#52360d)',
      graffiti: 'linear-gradient(135deg,#2a1030,#521d52)',
      water: 'linear-gradient(135deg,#0d2233,#0d4466)',
      park: 'linear-gradient(135deg,#0d2a0d,#1a5a1a)',
      other: 'linear-gradient(135deg,#1a1820,#2d2b52)'
    };
    return g[cat] || g.other;
  },

  categoryLabel(cat) {
    const l = { road: 'Road', lighting: 'Lighting', waste: 'Waste', graffiti: 'Graffiti', water: 'Water', park: 'Park', other: 'Other' };
    return l[cat] || 'Issue';
  },

  statusLabel(s) {
    return s === 'open' ? '● OPEN' : s === 'progress' ? '◐ IN PROGRESS' : '✓ RESOLVED';
  },

  toggleLike(id, btn) {
    btn.classList.add('animating');
    setTimeout(() => btn.classList.remove('animating'), 400);
    const added = DB.toggleLike(id);
    btn.classList.toggle('liked', added);
    const count = btn.querySelector('.vote-count');
    if (count) {
      const reports = DB.getReports();
      const r = reports.find(r => r.id === id);
      if (r) count.textContent = r.votes;
    }
    this.showToast(added ? 'Upvoted! Thanks for engaging.' : 'Vote removed.', added ? '❤️' : '💔');
  },

  toggleBookmark(id, btn) {
    const added = DB.toggleBookmark(id);
    btn.classList.toggle('bookmarked', added);
    this.showToast(added ? 'Saved to bookmarks!' : 'Removed from bookmarks.', added ? '🔖' : '📌');
  },

  // ===== DETAIL MODAL =====
  openReportDetail(id) {
    const r = DB.getReports().find(r => r.id === id);
    if (!r) return;
    const modal = document.getElementById('detail-modal');
    const body = document.getElementById('detail-body');
    const likes = DB.getLikes();
    const bookmarks = DB.getBookmarks();

    body.innerHTML = `
      <div class="modal-handle"></div>
      <div style="padding:0 0 4px">
        <div class="card-image-placeholder" style="background:${this.categoryGradient(r.category)};height:220px;border-radius:var(--radius-lg);margin-bottom:16px">
          <span style="font-size:64px">${r.emoji}</span>
          <div class="card-status status-${r.status}">${this.statusLabel(r.status)}</div>
        </div>

        <h2 class="modal-title">${r.title}</h2>
        <p style="font-size:14px;color:var(--text-secondary);line-height:1.6;margin-bottom:16px">${r.desc}</p>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
          <span class="chip active" style="cursor:default">${this.categoryLabel(r.category)}</span>
          <span class="chip" style="cursor:default;color:var(--text-secondary)">📍 ${r.location}</span>
          <span class="chip" style="cursor:default;color:var(--text-secondary)">🕐 ${r.time}</span>
        </div>

        ${r.aiSuggestion ? `
        <div class="ai-card" style="margin:0 0 16px">
          <div class="ai-icon">🤖</div>
          <div class="ai-content">
            <div class="ai-label">✦ AI Analysis</div>
            <div class="ai-text">${r.aiSuggestion}</div>
          </div>
        </div>` : ''}

        ${this.buildBASlider(r)}

        <div style="display:flex;gap:8px;margin-bottom:20px">
          <button class="action-btn ${likes.includes(r.id) ? 'liked' : ''}" style="flex:1;justify-content:center;padding:12px" onclick="App.toggleLike('${r.id}',this)">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            <span>${r.votes} Upvotes</span>
          </button>
          <button class="action-btn ${bookmarks.includes(r.id) ? 'bookmarked' : ''}" style="flex:1;justify-content:center;padding:12px" onclick="App.toggleBookmark('${r.id}',this)">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            <span>Save</span>
          </button>
          <button class="action-btn" style="flex:1;justify-content:center;padding:12px" onclick="App.openComments('${r.id}')">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>${r.comments.length}</span>
          </button>
        </div>

        <div style="display:flex;align-items:center;gap:10px;padding:12px;background:var(--bg-tertiary);border-radius:var(--radius-md)">
          <div class="author-avatar" style="width:40px;height:40px;font-size:14px">${r.author.avatar}</div>
          <div>
            <div style="font-size:13px;font-weight:700;font-family:'Syne',sans-serif;color:var(--text-primary)">${r.author.name}</div>
            <div style="font-size:12px;color:var(--text-muted)">Reported ${r.time}</div>
          </div>
          <div style="margin-left:auto" class="card-status status-${r.priority === 'high' ? 'open' : r.priority === 'medium' ? 'progress' : 'resolved'}">${r.priority?.toUpperCase()} PRIORITY</div>
        </div>
      </div>
    `;
    modal.classList.add('show');
    this.initBASlider();
  },

  buildBASlider(r) {
    if (r.status !== 'resolved') return '';
    return `
    <div style="margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;font-family:'Syne',sans-serif;margin-bottom:8px">Before / After</div>
      <div class="ba-container" id="ba-slider-${r.id}">
        <div class="ba-after" style="font-size:60px">${r.emoji}✅</div>
        <div class="ba-before" style="font-size:60px" id="ba-before-${r.id}">${r.emoji}❌</div>
        <div class="ba-divider" id="ba-div-${r.id}"></div>
        <div class="ba-handle" id="ba-handle-${r.id}">
          <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>
        </div>
        <div class="ba-label-before">BEFORE</div>
        <div class="ba-label-after">AFTER</div>
      </div>
    </div>`;
  },

  initBASlider() {
    const containers = document.querySelectorAll('.ba-container');
    containers.forEach(container => {
      const id = container.id.replace('ba-slider-', '');
      const before = document.getElementById(`ba-before-${id}`);
      const div = document.getElementById(`ba-div-${id}`);
      const handle = document.getElementById(`ba-handle-${id}`);
      if (!before) return;

      let dragging = false;
      const move = (x) => {
        const rect = container.getBoundingClientRect();
        let pct = Math.max(5, Math.min(95, ((x - rect.left) / rect.width) * 100));
        before.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
        div.style.left = pct + '%';
        handle.style.left = pct + '%';
      };

      container.addEventListener('mousedown', (e) => { dragging = true; move(e.clientX); });
      container.addEventListener('touchstart', (e) => { dragging = true; move(e.touches[0].clientX); }, { passive: true });
      document.addEventListener('mousemove', (e) => { if (dragging) move(e.clientX); });
      document.addEventListener('touchmove', (e) => { if (dragging) move(e.touches[0].clientX); }, { passive: true });
      document.addEventListener('mouseup', () => dragging = false);
      document.addEventListener('touchend', () => dragging = false);
    });
  },

  closeModal(id) {
    document.getElementById(id)?.classList.remove('show');
  },

  // ===== COMMENTS =====
  openComments(reportId) {
    const r = DB.getReports().find(r => r.id === reportId);
    if (!r) return;
    const modal = document.getElementById('comments-modal');
    const body = document.getElementById('comments-body');

    const renderComments = () => {
      const rep = DB.getReports().find(r => r.id === reportId);
      const list = document.getElementById('comments-list');
      if (!list) return;
      list.innerHTML = rep.comments.length ? rep.comments.map(c => `
        <div class="comment-item">
          <div class="author-avatar">${c.avatar}</div>
          <div class="comment-body">
            <div class="comment-name">${c.author}</div>
            <div class="comment-text">${c.text}</div>
            <div class="comment-time">${c.time}</div>
          </div>
        </div>
      `).join('') : `<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:14px">No comments yet. Be first!</div>`;
    };

    body.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-title">Comments (${r.comments.length})</div>
      <div id="comments-list" style="max-height:300px;overflow-y:auto"></div>
      <div class="comment-input-row">
        <textarea class="comment-input" id="comment-input" placeholder="Write a comment..." rows="1"></textarea>
        <div class="send-btn" onclick="App.submitComment('${reportId}')">
          <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        </div>
      </div>
    `;
    renderComments();
    modal.classList.add('show');
    modal._reportId = reportId;
  },

  submitComment(reportId) {
    const input = document.getElementById('comment-input');
    const text = input?.value.trim();
    if (!text) return;
    const user = DB.getUser();
    DB.addComment(reportId, {
      id: 'c' + Date.now(),
      author: user.name,
      avatar: user.avatar,
      text,
      time: 'just now'
    });
    input.value = '';
    const rep = DB.getReports().find(r => r.id === reportId);
    const list = document.getElementById('comments-list');
    if (list && rep) {
      list.innerHTML = rep.comments.map(c => `
        <div class="comment-item">
          <div class="author-avatar">${c.avatar}</div>
          <div class="comment-body">
            <div class="comment-name">${c.author}</div>
            <div class="comment-text">${c.text}</div>
            <div class="comment-time">${c.time}</div>
          </div>
        </div>
      `).join('');
      list.scrollTop = list.scrollHeight;
    }
    this.showToast('Comment posted!', '💬');
  },

  // ===== MAP PAGE =====
  renderMap() {
    const map = document.getElementById('map-canvas');
    if (!map) return;
    const reports = DB.getReports();

    // Render pins
    const pinsHTML = reports.map((r, i) => {
      const left = 10 + (r.lng % 80);
      const top = 15 + (r.lat % 65);
      return `
      <div class="map-pin" style="left:${left}%;top:${top}%;animation-delay:${i * 0.1}s" onclick="App.selectPin('${r.id}')" id="pin-${r.id}">
        <div class="pin-bubble ${r.status}">${r.emoji}</div>
        <div class="pin-shadow"></div>
      </div>`;
    }).join('');

    map.innerHTML += pinsHTML;
  },

  selectPin(id) {
    document.querySelectorAll('.map-pin').forEach(p => p.classList.remove('selected'));
    document.getElementById(`pin-${id}`)?.classList.add('selected');
    this.mapSelectedPin = id;

    const r = DB.getReports().find(r => r.id === id);
    if (!r) return;
    const sheet = document.getElementById('map-bottom-sheet');
    const body = document.getElementById('map-sheet-body');
    if (!sheet || !body) return;

    body.innerHTML = `
      <div style="display:flex;gap:12px;align-items:flex-start">
        <div style="font-size:36px;width:52px;height:52px;background:${this.categoryGradient(r.category)};border-radius:var(--radius-md);display:flex;align-items:center;justify-content:center;flex-shrink:0">${r.emoji}</div>
        <div style="flex:1">
          <div style="font-family:'Syne',sans-serif;font-weight:700;font-size:15px;color:var(--text-primary);margin-bottom:4px">${r.title}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">📍 ${r.location}</div>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="card-status status-${r.status}">${this.statusLabel(r.status)}</span>
            <span style="font-size:12px;color:var(--text-muted)">· ${r.votes} votes</span>
          </div>
        </div>
      </div>
      <button class="submit-btn" style="margin-top:14px" onclick="App.closeSheet();App.openReportDetail('${r.id}')">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
        View Full Report
      </button>
    `;
    sheet.classList.add('open');
  },

  closeSheet() {
    document.getElementById('map-bottom-sheet')?.classList.remove('open');
  },

  filterMap(status) {
    document.querySelectorAll('.map-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.filter === status);
    });
    document.querySelectorAll('.map-pin').forEach(pin => {
      const id = pin.id.replace('pin-', '');
      const r = DB.getReports().find(r => r.id === id);
      if (!r) return;
      pin.style.display = (status === 'all' || r.status === status) ? 'flex' : 'none';
    });
  },

  // ===== ACTIVITY =====
  renderActivity() {
    const reports = DB.getReports();
    const user = DB.getUser();
    const myReports = reports.filter(r => r.author.id === 'u001');
    const resolved = myReports.filter(r => r.status === 'resolved').length;

    // Stats
    const statsEl = document.getElementById('activity-stats');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-card">
          <div class="stat-number accent">${user.reports}</div>
          <div class="stat-label">Reports</div>
        </div>
        <div class="stat-card">
          <div class="stat-number green">${user.resolved}</div>
          <div class="stat-label">Resolved</div>
        </div>
        <div class="stat-card">
          <div class="stat-number pink">${user.upvotes}</div>
          <div class="stat-label">Upvotes</div>
        </div>
      `;
    }

    // Timeline
    const timelineEl = document.getElementById('activity-timeline');
    if (timelineEl) {
      const allEvents = [
        ...reports.map(r => ({ ...r, type: 'report' })),
        { id: 'e1', type: 'badge', title: '🏆 Badge Earned', desc: 'Power Reporter — 25 reports submitted', time: '1 week ago', status: 'resolved' },
        { id: 'e2', type: 'upvote', title: '❤️ Your report got 50 upvotes!', desc: 'Water main break on Central Blvd', time: '2 days ago', status: 'open' },
        { id: 'e3', type: 'resolved', title: '✅ Issue Resolved', desc: 'Pothole on Elm Street — marked resolved by city', time: '3 days ago', status: 'resolved' }
      ];
      timelineEl.innerHTML = allEvents.slice(0, 8).map((e, i) => `
        <div class="timeline-item" style="animation-delay:${i * 0.08}s">
          <div class="timeline-dot ${e.status}">${e.emoji || (e.type === 'report' ? '📋' : e.type === 'badge' ? '🏆' : '📣')}</div>
          <div class="timeline-card" ${e.type === 'report' ? `onclick="App.openReportDetail('${e.id}')"` : ''}>
            <div class="timeline-title">${e.title || e.type === 'report' ? e.title : e.title}</div>
            <div class="timeline-sub">${e.desc || e.location}</div>
            <div class="timeline-time">${e.time}</div>
          </div>
        </div>
      `).join('');
    }

    // XP Ring
    const ringEl = document.getElementById('xp-ring');
    if (ringEl) {
      const pct = (user.xp % 1000) / 10;
      const offset = 251 - (251 * pct / 100);
      ringEl.innerHTML = `
        <div class="progress-ring-wrap">
          <svg width="90" height="90" class="progress-ring">
            <circle class="progress-ring-bg" cx="45" cy="45" r="40"/>
            <circle class="progress-ring-fill" cx="45" cy="45" r="40" style="stroke-dashoffset:${offset}"/>
          </svg>
          <div style="position:absolute;text-align:center">
            <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:18px;color:var(--text-primary)">Lv.${user.level}</div>
            <div style="font-size:10px;color:var(--text-muted)">${user.xp} XP</div>
          </div>
        </div>
      `;
    }
  },

  // ===== PROFILE =====
  renderProfile() {
    const user = DB.getUser();
    const reports = DB.getReports();

    const nameEl = document.getElementById('profile-name');
    const handleEl = document.getElementById('profile-handle');
    if (nameEl) nameEl.textContent = user.name;
    if (handleEl) handleEl.textContent = user.handle;

    const statsEl = document.getElementById('profile-stats');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="profile-stat">
          <div class="profile-stat-num">${user.reports}</div>
          <div class="profile-stat-label">Reports</div>
        </div>
        <div class="profile-stat">
          <div class="profile-stat-num">${user.resolved}</div>
          <div class="profile-stat-label">Resolved</div>
        </div>
        <div class="profile-stat">
          <div class="profile-stat-num">${user.streak}🔥</div>
          <div class="profile-stat-label">Streak</div>
        </div>
      `;
    }

    // Settings toggles
    const settings = DB.getSettings();
    document.querySelectorAll('.menu-toggle[data-setting]').forEach(toggle => {
      const key = toggle.dataset.setting;
      toggle.classList.toggle('on', !!settings[key]);
      toggle.addEventListener('click', () => {
        settings[key] = !settings[key];
        toggle.classList.toggle('on', settings[key]);
        DB.set(DB.KEYS.SETTINGS, settings);
        App.showToast(settings[key] ? `${key} enabled` : `${key} disabled`, '⚙️');
      });
    });

    // Theme opts
    document.querySelectorAll('.theme-opt').forEach(opt => {
      opt.addEventListener('click', () => App.applyTheme(opt.dataset.theme));
    });
  },

  // ===== REPORT FORM =====
  initReport() {
    this.resetReport();
  },

  resetReport() {
    this.reportStep = 1;
    this.reportData = { images: [] };
    this.selectedCategory = null;
    this.selectedPriority = 'medium';
    this.updateSteps();
  },

  updateSteps() {
    document.querySelectorAll('.report-step-content').forEach(el => {
      el.classList.toggle('active', parseInt(el.dataset.step) === this.reportStep);
    });
    document.querySelectorAll('.step-dot').forEach(dot => {
      const s = parseInt(dot.dataset.step);
      dot.classList.toggle('active', s === this.reportStep);
      dot.classList.toggle('done', s < this.reportStep);
    });
    document.querySelectorAll('.step-line').forEach(line => {
      line.classList.toggle('done', parseInt(line.dataset.after) < this.reportStep);
    });
  },

  nextStep() {
    if (this.reportStep === 1) {
      const title = document.getElementById('report-title-input')?.value.trim();
      const desc = document.getElementById('report-desc')?.value.trim();
      if (!title) { this.showToast('Please enter a title', '⚠️'); return; }
      if (!this.selectedCategory) { this.showToast('Please select a category', '⚠️'); return; }
      this.reportData.title = title;
      this.reportData.desc = desc;
      this.reportData.category = this.selectedCategory;
    }
    if (this.reportStep === 2) {
      const loc = document.getElementById('report-location')?.value.trim();
      this.reportData.location = loc || 'Location not specified';
      this.reportData.priority = this.selectedPriority || 'medium';
    }
    if (this.reportStep < 3) {
      this.reportStep++;
      this.updateSteps();
    } else {
      this.submitReport();
    }
  },

  prevStep() {
    if (this.reportStep > 1) {
      this.reportStep--;
      this.updateSteps();
    }
  },

  selectCategory(cat, el) {
    document.querySelectorAll('.category-item').forEach(i => i.classList.remove('selected'));
    el.classList.add('selected');
    this.selectedCategory = cat;
  },

  selectPriority(p, el) {
    document.querySelectorAll('.priority-item').forEach(i => i.classList.remove('selected'));
    el.classList.add('selected');
    this.selectedPriority = p;
  },

  toggleVoice(btn) {
    this.isRecording = !this.isRecording;
    btn.classList.toggle('recording', this.isRecording);
    btn.querySelector('span').textContent = this.isRecording ? 'Listening... Tap to stop' : 'Voice Description';
    if (this.isRecording) {
      setTimeout(() => {
        if (this.isRecording) {
          this.isRecording = false;
          btn.classList.remove('recording');
          btn.querySelector('span').textContent = 'Voice Description';
          const desc = document.getElementById('report-desc');
          if (desc && !desc.value) desc.value = 'Large pothole approximately 2 feet wide on the main road...';
          this.showToast('Voice recorded!', '🎙️');
        }
      }, 3000);
    }
  },

  submitReport() {
    const emojis = { road: '🕳️', lighting: '💡', waste: '🗑️', graffiti: '🎨', water: '💧', park: '🌳', other: '📍' };
    const newReport = {
      id: 'r' + Date.now(),
      title: this.reportData.title,
      desc: this.reportData.desc || 'No description provided.',
      category: this.reportData.category,
      emoji: emojis[this.reportData.category] || '📍',
      status: 'open',
      priority: this.reportData.priority,
      location: this.reportData.location,
      lat: Math.floor(Math.random() * 60) + 10,
      lng: Math.floor(Math.random() * 70) + 10,
      author: { name: DB.getUser().name, avatar: DB.getUser().avatar, id: 'u001' },
      votes: 0,
      comments: [],
      time: 'just now',
      date: new Date().toISOString().split('T')[0],
      images: [],
      trending: false,
      aiSuggestion: null
    };
    DB.addReport(newReport);

    // Update user stats
    const user = DB.getUser();
    user.reports += 1;
    user.xp += 120;
    DB.set(DB.KEYS.USER, user);

    // Show success
    const overlay = document.getElementById('success-overlay');
    overlay?.classList.add('show');
    setTimeout(() => {
      overlay?.classList.remove('show');
      this.resetReport();
      this.renderHome();
      this.renderActivity();
      this.navigate('home');
    }, 2800);
  },

  // ===== STORIES =====
  initStoryViewer() {
    // Already in HTML
  },

  openStory(id) {
    const story = STORIES_DATA.find(s => s.id === id);
    if (!story || story.isAdd) return;

    const viewer = document.getElementById('story-viewer');
    const content = document.getElementById('story-content');
    const caption = document.getElementById('story-caption');
    const username = document.getElementById('story-username');
    const usertime = document.getElementById('story-usertime');
    const bgEl = document.getElementById('story-bg');

    if (bgEl) bgEl.style.background = story.bg;
    if (username) username.textContent = story.user;
    if (usertime) usertime.textContent = 'Today · 2h ago';
    if (content) content.querySelector('.story-emoji').textContent = story.emoji;
    if (caption) caption.textContent = story.caption;

    // Progress bars
    const segs = document.querySelectorAll('.story-seg-fill');
    segs.forEach(s => { s.className = 'story-seg-fill'; s.style.width = '0%'; });
    if (segs[0]) segs[0].classList.add('active');

    viewer.classList.add('open');
    story.viewed = true;

    this._storyTimer = setTimeout(() => this.closeStory(), 4500);
  },

  closeStory() {
    clearTimeout(this._storyTimer);
    document.getElementById('story-viewer')?.classList.remove('open');
    this.renderStories();
  },

  // ===== AI FAB =====
  initAIFab() {
    const fab = document.getElementById('ai-fab');
    if (!fab) return;
    fab.addEventListener('click', () => {
      const msgs = [
        '🔍 3 new reports in your area this week!',
        '💡 Try adding photos to boost your report visibility.',
        '🏆 You\'re in top 10% of reporters this month!',
        '⚡ Road damage reports are trending. Check the map!'
      ];
      this.showToast(msgs[Math.floor(Math.random() * msgs.length)], '🤖');
    });
  }
};

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => App.init());
