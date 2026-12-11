// ===== DATA MODULE =====
const DB = {
  KEYS: {
    REPORTS: 'cl_reports',
    USER: 'cl_user',
    THEME: 'cl_theme',
    BOOKMARKS: 'cl_bookmarks',
    LIKES: 'cl_likes',
    SETTINGS: 'cl_settings'
  },

  get(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch { return null; }
  },

  set(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  },

  init() {
    if (!this.get(this.KEYS.USER)) {
      this.set(this.KEYS.USER, {
        name: 'Alex Rivera',
        handle: '@alexr',
        avatar: 'AR',
        level: 7,
        xp: 2840,
        joined: '2024-01-15',
        reports: 28,
        resolved: 19,
        upvotes: 342,
        streak: 12
      });
    }
    if (!this.get(this.KEYS.REPORTS)) {
      this.set(this.KEYS.REPORTS, SEED_REPORTS);
    }
    if (!this.get(this.KEYS.SETTINGS)) {
      this.set(this.KEYS.SETTINGS, {
        notifications: true,
        emailAlerts: false,
        locationSharing: true,
        publicProfile: true,
        darkAutoSwitch: false,
        soundEnabled: true
      });
    }
    if (!this.get(this.KEYS.LIKES)) this.set(this.KEYS.LIKES, []);
    if (!this.get(this.KEYS.BOOKMARKS)) this.set(this.KEYS.BOOKMARKS, []);
  },

  getReports() { return this.get(this.KEYS.REPORTS) || []; },
  getUser() { return this.get(this.KEYS.USER); },
  getTheme() { return this.get(this.KEYS.THEME) || 'light'; },
  getSettings() { return this.get(this.KEYS.SETTINGS) || {}; },
  getLikes() { return this.get(this.KEYS.LIKES) || []; },
  getBookmarks() { return this.get(this.KEYS.BOOKMARKS) || []; },

  addReport(report) {
    const reports = this.getReports();
    reports.unshift(report);
    this.set(this.KEYS.REPORTS, reports);
  },

  toggleLike(id) {
    const likes = this.getLikes();
    const idx = likes.indexOf(id);
    if (idx > -1) likes.splice(idx, 1);
    else likes.push(id);
    this.set(this.KEYS.LIKES, likes);
    // Update report votes
    const reports = this.getReports();
    const rep = reports.find(r => r.id === id);
    if (rep) {
      rep.votes = idx > -1 ? (rep.votes - 1) : (rep.votes + 1);
      this.set(this.KEYS.REPORTS, reports);
    }
    return idx === -1;
  },

  toggleBookmark(id) {
    const bks = this.getBookmarks();
    const idx = bks.indexOf(id);
    if (idx > -1) bks.splice(idx, 1);
    else bks.push(id);
    this.set(this.KEYS.BOOKMARKS, bks);
    return idx === -1;
  },

  addComment(reportId, comment) {
    const reports = this.getReports();
    const rep = reports.find(r => r.id === reportId);
    if (rep) {
      rep.comments.push(comment);
      this.set(this.KEYS.REPORTS, reports);
    }
  }
};

const SEED_REPORTS = [
  {
    id: 'r001',
    title: 'Large pothole on Elm Street',
    desc: 'Dangerous pothole near intersection causing vehicle damage. About 2ft wide and 6 inches deep. Multiple cars have been damaged.',
    category: 'road',
    emoji: '🕳️',
    status: 'progress',
    priority: 'high',
    location: 'Elm St & 5th Ave',
    lat: 35, lng: 45,
    author: { name: 'Sarah M.', avatar: 'SM', id: 'u002' },
    votes: 47,
    comments: [
      { id: 'c1', author: 'Mike T.', avatar: 'MT', text: 'My tire blew out here yesterday!', time: '2h ago' },
      { id: 'c2', author: 'City Works', avatar: 'CW', text: 'Repair crew dispatched. ETA: 2 days.', time: '1h ago' }
    ],
    time: '3 hours ago',
    date: '2025-04-08',
    images: [],
    trending: true,
    aiSuggestion: 'Similar potholes reported 3 blocks away. Possible water main leak causing road damage.'
  },
  {
    id: 'r002',
    title: 'Broken streetlight – safety concern',
    desc: 'Streetlight has been out for 2 weeks. Area is completely dark at night making it unsafe for pedestrians.',
    category: 'lighting',
    emoji: '💡',
    status: 'open',
    priority: 'medium',
    location: 'Oak Ave, Block 7',
    lat: 42, lng: 28,
    author: { name: 'James K.', avatar: 'JK', id: 'u003' },
    votes: 31,
    comments: [
      { id: 'c3', author: 'Linda P.', avatar: 'LP', text: 'Very scary walking here at night.', time: '5h ago' }
    ],
    time: '1 day ago',
    date: '2025-04-07',
    images: [],
    trending: false,
    aiSuggestion: null
  },
  {
    id: 'r003',
    title: 'Illegal dumping – vacant lot',
    desc: 'Large pile of construction waste illegally dumped in vacant lot. Includes asbestos-looking materials. Health hazard.',
    category: 'waste',
    emoji: '🗑️',
    status: 'open',
    priority: 'high',
    location: 'Corner of Pine & 3rd',
    lat: 60, lng: 55,
    author: { name: 'Tom R.', avatar: 'TR', id: 'u004' },
    votes: 89,
    comments: [],
    time: '2 days ago',
    date: '2025-04-06',
    images: [],
    trending: true,
    aiSuggestion: 'This area has 3 prior dumping incidents. Recommend installing surveillance.'
  },
  {
    id: 'r004',
    title: 'Graffiti on community center wall',
    desc: 'Large vandalism on east wall of Riverside Community Center. Paint looks fresh, likely done overnight.',
    category: 'graffiti',
    emoji: '🎨',
    status: 'resolved',
    priority: 'low',
    location: 'Riverside Community Center',
    lat: 30, lng: 70,
    author: { name: 'Maria G.', avatar: 'MG', id: 'u005' },
    votes: 14,
    comments: [
      { id: 'c4', author: 'City Clean', avatar: 'CC', text: 'Cleaned up this morning! Great report.', time: '2h ago' }
    ],
    time: '4 days ago',
    date: '2025-04-04',
    images: [],
    trending: false,
    aiSuggestion: null
  },
  {
    id: 'r005',
    title: 'Water main break – flooding sidewalk',
    desc: 'Water gushing from underground pipe on Central Blvd. Sidewalk flooded. Water pressure low in area.',
    category: 'water',
    emoji: '💧',
    status: 'progress',
    priority: 'high',
    location: 'Central Blvd, near #450',
    lat: 50, lng: 40,
    author: { name: 'Alex Rivera', avatar: 'AR', id: 'u001' },
    votes: 62,
    comments: [
      { id: 'c5', author: 'Water Dept', avatar: 'WD', text: 'Crew on site. Estimated 4h repair.', time: '30m ago' }
    ],
    time: '6 hours ago',
    date: '2025-04-08',
    images: [],
    trending: true,
    aiSuggestion: 'Water main in this area is 47 years old. Full replacement recommended.'
  }
];

const STORIES_DATA = [
  { id: 's1', user: 'You', avatar: '🙂', emoji: '➕', isAdd: true, viewed: false },
  { id: 's2', user: 'Sarah M.', avatar: 'SM', emoji: '🕳️', bg: 'linear-gradient(135deg,#1a1830,#6C63FF)', caption: 'Pothole on Elm Street fixed in 2 days! Community power 💪', viewed: false },
  { id: 's3', user: 'CityWorks', avatar: 'CW', emoji: '🔧', bg: 'linear-gradient(135deg,#0f3443,#34e89e)', caption: 'Road crew busy this week. 12 potholes fixed across the city!', viewed: false },
  { id: 's4', user: 'Tom R.', avatar: 'TR', emoji: '🌳', bg: 'linear-gradient(135deg,#1e3c20,#43E0A2)', caption: 'Park cleanup success! Thanks to all 47 volunteers 🌿', viewed: true },
  { id: 's5', user: 'Maria G.', avatar: 'MG', emoji: '✨', bg: 'linear-gradient(135deg,#3d1a78,#FF6584)', caption: 'Before & after: Graffiti gone from community center!', viewed: true },
  { id: 's6', user: 'James K.', avatar: 'JK', emoji: '💡', bg: 'linear-gradient(135deg,#2c3e50,#f39c12)', caption: 'New LED lights installed on Oak Ave. Brighter & safer now!', viewed: false }
];

const AI_SUGGESTIONS = [
  { emoji: '🤖', text: 'Pothole cluster detected on Elm Street area — 5 reports in the last 48 hours. Prioritize now?' },
  { emoji: '🔍', text: 'Your report #r005 is trending! 62 people upvoted in 6 hours.' },
  { emoji: '🏆', text: "You're only 160 XP away from Level 8! Submit 2 more reports to unlock." },
  { emoji: '⚡', text: 'High-priority: Water main break reports surging in downtown area.' }
];
