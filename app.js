/* Retention Desk: generated from the canvas source. Do not edit by hand. */
class Component extends DCLogic {
  constructor(p){ super(p); this.state = { theme:'light', screen:'queue', seg:'All segments', type:'All client types', band:-1, sort:'risk', page:0, lostPage:0, sel:null, q:'', chat:false, draft:'', msgs:[], cases:{}, picked:{}, statusF:'all', per:12, role:'lead', fOutcome:'', fErr:'', fMine:false, fNext:'', fNote:'', sync:'', syncErr:false, apiOk:false, apiDown:false, calls7d:null, asking:false, askOn:false, askLeft:null, view:null, range:'all', n:120, minAum:0, minProb:0 }; this.M = null; try { if (!localStorage.getItem('rd-v3-help-seen')) { this.state.screen = 'help'; localStorage.setItem('rd-v3-help-seen', '1'); } } catch (e) {} try { const sv = JSON.parse(localStorage.getItem('rd-public-cases') || 'null'); if (sv && typeof sv === 'object') this.state.cases = sv; } catch (e) {} }
  persist(cs){ try { localStorage.setItem('rd-public-cases', JSON.stringify(cs)); } catch (e) {} return cs; }
  // Write-back: the Worker keeps each visitor's actions for 7 days. Empty apiBase = this browser only.
  get apiBase(){ try { const u = (window.RD_CONFIG && window.RD_CONFIG.apiBase) || ''; return /^https:\/\/|^http:\/\/localhost/.test(u) ? u.replace(/\/+$/, '') : ''; } catch (e) { return ''; } }
  vid(){ const mk = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => { const r0 = Math.random() * 16 | 0; return (ch === 'x' ? r0 : (r0 & 3 | 8)).toString(16); }));
    try { let v = localStorage.getItem('rd-v3-vid'); if (!v || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)) { v = mk(); localStorage.setItem('rd-v3-vid', v); } return v; } catch (e) { return this._vid || (this._vid = mk()); } }
  whenL(ms){ const d0 = new Date(ms), n0 = new Date(); return d0.toDateString() === n0.toDateString() ? d0.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : d0.toLocaleDateString([], { month:'short', day:'numeric' }); }
  applyEv(cs0, e){ const cs = Object.assign({}, cs0), id = e.client_id; const c = Object.assign({ status:'Not contacted', mine:false, log:[], next:'' }, cs[id] || {}); c.log = c.log.slice(); const when = this.whenL(e.created_at);
    const map = { 'Reached, staying':'Retained', 'Reached, still at risk':'Follow-up', 'No answer':'Contacted', 'Left voicemail':'Contacted' };
    if (e.kind === 'call') { c.status = e.follow_up && map[e.outcome] !== 'Retained' ? 'Follow-up' : map[e.outcome]; c.next = e.follow_up || ''; c.log.push({ when, outcome:e.outcome, next:e.follow_up || '', note:e.note || '' }); if (e.assign) c.mine = true; }
    else if (e.kind === 'review') { c.status = c.status === 'Retained' ? 'Retained' : 'Follow-up'; c.log.push({ when, outcome:'Portfolio review booked', next:'', note:'' }); }
    else if (e.kind === 'assign') c.mine = true;
    else if (e.kind === 'contacted') { if (c.status === 'Not contacted') c.status = 'Contacted'; }
    else if (e.kind === 'uncontacted') { if (c.status === 'Contacted') c.status = 'Not contacted'; }
    cs[id] = c; return cs; }
  api(method, path, body){ return fetch(this.apiBase + path, { method, headers: body ? { 'Content-Type':'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
    .then(r => r.json().catch(() => ({})).then(j => { if (!r.ok || !j.ok) throw new Error(j.error || 'The server did not answer.'); return j; })); }
  act(ev){ const prev = this.state.cases, created_at = Date.now();
    const cs = ev.ids.reduce((a, id) => this.applyEv(a, { client_id:id, kind:ev.kind, outcome:ev.outcome, follow_up:ev.follow_up, note:ev.note, assign:ev.assign, created_at }), prev);
    const patch = Object.assign({ cases: this.persist(cs) }, ev.patch || {});
    if (!this.apiBase || !this.state.apiOk) return this.setState(patch);
    this.setState(Object.assign(patch, { sync:'Saving…', syncErr:false }));
    const body = { vid:this.vid(), kind:ev.kind, ids:ev.ids };
    if (ev.kind === 'call') { body.outcome = ev.outcome; if (ev.follow_up) body.follow_up = ev.follow_up; if (ev.note) body.note = ev.note; body.assign = !!ev.assign; }
    this.api('POST', '/events', body).then(j => { this.setState({ calls7d:j.calls_7d, sync:'Saved', syncErr:false }); clearTimeout(this._syncT); this._syncT = setTimeout(() => { if (!this.state.syncErr) this.setState({ sync:'' }); }, 3000); })
      .catch(e => this.setState({ cases: this.persist(prev), sync:'Not saved: ' + e.message, syncErr:true })); }
  loadRemote(){ if (!this.apiBase) return;
    this.api('GET', '/events?vid=' + this.vid()).then(j => { const cs = j.events.reduce((a, e) => this.applyEv(a, e), {}); this.setState({ cases: this.persist(cs), apiOk:true }); }).catch(() => this.setState({ apiOk:false, apiDown:true }));
    this.api('GET', '/stats').then(j => this.setState({ calls7d:j.calls_7d })).catch(() => {});
    this.api('GET', '/ask').then(j => this.setState({ askOn: !!j.on })).catch(() => {}); }
  componentDidMount(){
    Promise.resolve(window.RD_DATA).then(d => { this.M = this.prep(d); this.forceUpdate(); this.loadRemote(); });
  }
  prep(d){
    const L = d.lookups, asof = new Date((d.meta.asOf || '2026-11-02') + 'T00:00:00Z');
    const RT = d.riskTable, B = RT.bands;
    const bandIdx = v => { let i = 0; B.forEach((x, k) => { if (v >= x) i = k; }); return i; };
    const prob = (age, aum) => RT.table[RT.labels[bandIdx(aum)]].p[Math.min(4, Math.floor(age / 30))];
    const C = d.clients.map(a => { const age = Math.round((asof - new Date(a[6] + 'T00:00:00Z')) / 864e5); const o = { id:a[0], name:a[1], seg:L['Market Segment'][a[2]], type:L['Client Type'][a[3]], aum:a[4], att:a[5], join:a[6], attr:a[7], eng:L['Engagement'][a[8]], touch:L['Last Touch Point'][a[9]], outflow:L['Money Outflow'][a[10]], offer:L['Retention Offer'][a[11]], npsType:L['NPS Type'][a[12]], npsScore:a[13], wallet:L['Wallet Income Indicator'][a[14]], appRate:a[15], appAmt:a[16], income:a[17], advisor:a[18], tenure:a[19], lost:a[20], age }; o.ab = bandIdx(a[4]); o.prob = o.att ? null : prob(age, a[4]); return o; });
    const byId = {}; C.forEach(c => byId[c.id] = c);
    const win = C.filter(c => !c.att && c.age < 120);
    const months = d.months.slice();
    const series = months.map(m => { const [y, mm] = m.split('-').map(Number); let e = new Date(Date.UTC(y, mm, 0)); if (e > asof) e = asof; const es = e.toISOString().slice(0,10); let n = 0, aum = 0; C.forEach(c => { if (c.join <= es && (!c.attr || c.attr > es) && !(c.att && !c.attr) && (e - new Date(c.join + 'T00:00:00Z')) / 864e5 < 120) { n++; aum += c.aum; } }); const mon = d.monthly.find(x => x.m === m); return { m, n, aum, joins: mon.joins, attr: mon.attr }; });
    return { d, C, byId, win, series, RT };
  }
  renderVals() {
    const st = this.state, dark = st.theme === 'dark';
    // Each screen opens at the top. Opening a different client in Client 360 counts as a new view; paging, filters and saving a call do not.
    const viewKey = st.screen + (st.screen === 'client' ? ':' + st.sel : '');
    if (this._viewKey !== undefined && this._viewKey !== viewKey) { setTimeout(() => { try { window.scrollTo(0, 0); if (document.scrollingElement) document.scrollingElement.scrollTop = 0; const mEl = document.querySelector('main[data-main]'); if (mEl) mEl.scrollTop = 0; } catch (e) {} }, 0); }
    this._viewKey = viewKey;
    const TD = { askIcon:'#F7C948', askIconLine:'#F7C948', bg:'#0D131B', side:'#0A1017', sideLine:'#1C2633', panel:'#141C26', panel2:'#0F1620', head:'#111923', line:'#222D3B', text:'#E6EBF2', body:'#C3CDD9', muted:'#9AA7B8', faint:'#7F8B9C', track:'#222D3B', amber:'#E3A33B', amberBd:'#E3A33B', amberText:'#F5C46E', amberBg:'transparent', medBd:'#3B2B14', medBg:'#3B2B14', medFg:'#F5B862', medBar:'#F0AE4E', hiBg:'#C62828', hiFg:'#FFFFFF', lowBg:'#1B2633', onAmber:'#1A0E05', red:'#C62828', redText:'#F08FA6', onRed:'#FFFFFF', redBg:'#3A1622', peak:'#6E7D91', green:'#3DAE73', greenText:'#7BD6A4', primary:'#5B8BC4', onPrimary:'#06121F', blue:'#5B8BC4', blueText:'#8FB4DE', blueLine:'#26405F', link:'#8FB4DE', badgeBg:'#3A2E14', badgeFg:'#F5C46E', avatar:'#26405F', note:'#1A2533', neutral:'#3A4757', navActive:'#1B2633', chipBg:'#1B2633', rowSel:'#18222E', areaFill:'#5B8BC4', areaOp:'0.16' };
    const TL = { askIcon:'#F7C948', askIconLine:'#B26B00', bg:'#F2F3F5', side:'#FFFFFF', sideLine:'#DDE0E5', panel:'#FFFFFF', panel2:'#F7F8FA', head:'#F7F8FA', line:'#DDE0E5', text:'#172730', body:'#172730', muted:'#53636D', faint:'#53636D', track:'#E8EAEE', amber:'#B97D12', amberBd:'#E6C47A', amberText:'#794C0D', amberBg:'#FFF0CD', medBd:'#FFE7D6', medBg:'#FFE7D6', medFg:'#A63F0A', medBar:'#D46A28', hiBg:'#9C2F50', hiFg:'#FFFFFF', lowBg:'#EEF0F3', onAmber:'#FFFFFF', red:'#9C2F50', redText:'#9C2F50', onRed:'#FFFFFF', redBg:'#F6E4EA', peak:'#7F8A98', green:'#266650', greenText:'#266650', primary:'#2F6FBF', onPrimary:'#FFFFFF', blue:'#2F6FBF', blueText:'#1F5598', blueLine:'#BFD3EE', link:'#1F5598', badgeBg:'#FFF0CD', badgeFg:'#794C0D', avatar:'#DCE7F6', note:'#F7F8FA', neutral:'#C3C9D1', navActive:'#EEF3FA', chipBg:'#F7F8FA', rowSel:'#EEF3FA', areaFill:'#DCE7F6', areaOp:'1' };
    const ACC = ['amber', 'amberBd', 'amberText', 'red', 'redText', 'onRed', 'hiBg', 'hiFg', 'medBd', 'medBg', 'medFg', 'medBar', 'green', 'greenText', 'primary', 'onPrimary', 'blue', 'blueText', 'link', 'areaFill', 'areaOp'];
    const TLx = Object.assign({}, TL); ACC.forEach(k => { TLx[k] = TD[k]; });
    Object.assign(TLx, { askIcon:'#F7C948', askIconLine:'#B26B00', red:'#C62828', onRed:'#FFFFFF', hiBg:'#C62828', hiFg:'#FFFFFF', medBg:'#FFEFD6', medBd:'#FFEFD6', medFg:'#B35E00', medBar:'#F0AE4E', amberText:'#C95A0E', amberBd:'#F0AE4E', redText:'#B03A5A', blueText:'#2F6197', link:'#2F6197', greenText:'#24804F' });
    const t = dark ? TD : TLx, s = TD;
    const base = { t, s, setDark:() => this.setState({ theme:'dark' }), setLight:() => this.setState({ theme:'light' }), darkOn: dark?'true':'false', lightOn: dark?'false':'true',
      darkBg: dark ? s.navActive : 'transparent', darkFg: dark ? s.text : s.muted, lightBg: dark ? 'transparent' : s.navActive, lightFg: dark ? s.muted : s.text,
      chatOpen: st.chat, chatOn: st.chat?'true':'false', chatBtnBg: st.chat ? t.blue : 'transparent', chatBtnFg: st.chat ? '#fff' : t.text, chatBd: st.chat ? t.blue : t.line, toggleChat: () => this.setState({ chat: !st.chat }) };
    const helpGo = (k, extra) => () => this.setState(Object.assign({ screen:k, view:null }, extra || {}));
    const onHelp = st.screen === 'help';
    const B = { role:'help/s1-role.png', ov:'help/s2-overview.png', risk:'help/s3-risk.png', queue:'help/s3-queue.png', client:'help/s4-client.png', log:'help/s5-log.png', cov:'help/s6-coverage.png', ask:'help/s7-ask.png' };
    const D = { role:'help/dark/s1-role.png', ov:'help/dark/s2-overview.png', risk:'help/dark/s3-risk.png', queue:'help/dark/s3-queue.png', client:'help/dark/s4-client.png', log:'help/dark/s5-log.png', cov:'help/dark/s6-coverage.png', ask:'help/dark/s7-ask.png' };
    const HI = dark ? D : B;
    Object.assign(base, { helpSaveNote: st.apiOk ? 'Calls are saved for 7 days, and only you can see yours.' : (!this.apiBase ? 'Preview: calls are saved in this browser only.' : st.apiDown ? 'The save server can’t be reached right now, so calls are saved in this browser only.' : 'Connecting to the save server…'), helpLine: dark ? '#3D4A5C' : '#B4BBC5', helpOn: onHelp ? 'page' : 'false', helpBg: onHelp ? s.navActive : 'transparent', helpEdge: onHelp ? 'inset 2px 0 0 ' + s.primary : 'none', toggleHelp: helpGo('help'), helpStart: helpGo('queue', { statusF:'all', page:0 }),
      helpSteps: [
        ['role', 'The sidebar with the Viewing as menu set to Team lead', 'Choose who you are', 'Use “Viewing as” at the top of the sidebar to pick a role. Team leads see the whole queue, Advisors see clients that are assigned to them, and Executives start on Firm Overview.', '', null],
        ['ov', 'Firm Overview with active AUM over time and AUM joined and lost', 'See how the firm is doing', 'Firm Overview shows active AUM over time, the AUM that joined and left, and how many new clients are still with us at day 120.', 'Open Firm Overview', helpGo('overview')],
        ['risk', 'The top of the Risk Queue with AUM at risk and the high chance banner', 'See what is at risk now', 'The top of the Risk Queue shows how much AUM is at risk in the first 120 days and how many clients have a high chance of leaving.', 'Open the Risk Queue', helpGo('queue', { statusF:'all', page:0 })],
        ['queue', 'The Risk Queue with three clients ticked and the Assign to me button', 'Pick who to call', 'The queue ranks clients by AUM at risk. Tick a client, then select “Assign to me”. The “Assigned to me” tab can also give you the top 10 clients by AUM at risk. Clients are most likely to leave between days 60 and 89.', '', null],
        ['client', 'Client 360 for one client with AUM, days since joining and chance of leaving', 'Know the client before we call', 'Client 360 shows the client’s chance of leaving, where they are on the 120-day curve, what we know about them and similar clients.', 'Open Client 360', helpGo('client')],
        ['log', 'The Log a Call form with outcome, follow-up date, note and Save call', 'Log the call', 'Choose the outcome, set a follow-up date, add a note and select “Save call”. If you reached the client but they’re still at risk, a follow-up date is required. The status tabs show who is in progress, retained or not contacted yet.', '', null],
        ['cov', 'The Call Coverage Planner with a slider and the share of AUM at risk reached', 'Check our coverage', 'The Call Coverage Planner, under the Risk Queue, shows how much AUM at risk and how many likely leavers we reach for the number of clients we call.', '', null],
        ['ask', 'The Ask the Data panel with a question box and suggested questions', 'Ask a question', '“Ask the Data”, at the top right, answers questions about your clients in plain English. Pick a suggested question or type your own, up to 25 a day.', '', null]
      ].map(([key, alt, title, body, goL, g], i) => ({ n: i + 1, img: HI[key], alt, title, body, goL, go: g || (() => {}), goShow: g ? 'inline-block' : 'none', pos: key === 'log' ? 'right top' : 'left top' })) });
    const go = s => () => this.setState({ screen:s, view:null });
    const roles = { lead:['Team lead','All clients, all advisors'], advisor:['Advisor','Clients assigned to you'], exec:['Executive','Starts on Firm Overview'] };
    base.roleOpts = Object.keys(roles).map(v => ({ v, label: roles[v][0], sel: v === st.role }));
    base.roleSub = roles[st.role][1];
    base.onRole = e => { const r = e.target.value; this.setState(r === 'exec' ? { role:r, screen:'overview' } : r === 'advisor' ? { role:r, screen:'queue', statusF:'mine', page:0 } : { role:r, screen:'queue', statusF:'all', page:0 }); };
    const icons = { queue:'M4 6h16M4 12h16M4 18h10', client:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-4 4-6 8-6s7 2 8 6', offers:'M20 12v8H4v-8M2 7h20v5H2zM12 22V7', lost:'M16 17l5-5-5-5M21 12H9M12 21H5a2 2 0 01-2-2V5a2 2 0 012-2h7' , overview:'M4 20V10M10 20V4M16 20v-7M22 20H2', model:'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z'};
    const highN = this.M ? this.M.win.filter(c => c.prob >= 0.75).length : 0;
    base.nav = [['overview','Firm Overview',''],['queue','Risk Queue', highN ? highN + ' high' : ''],['client','Client 360',''],['offers','Retention Offers',''],['lost','Lost Clients', this.M ? this.M.C.filter(c => c.att).length.toLocaleString() : ''],['model','Model & Data','']].map(([k,l,b]) => { const on = st.screen === k; return { label:l, badge:b, badgeBg: k === 'queue' ? s.red : s.chipBg, badgeFg: k === 'queue' ? s.onRed : s.muted, badgeTip: k === 'queue' ? 'Clients with a high (75%+) chance of leaving' : 'Clients who have left', badgeShow: b ? 'inline-block':'none', icon:icons[k], go:go(k), cur: on?'page':'false', fg: on ? s.text : s.body, bg: on ? s.navActive : 'transparent', edge: on ? 'inset 2px 0 0 ' + s.primary : 'none' }; });
    const crumbs = { overview:['Retention / Firm Overview','How the firm is doing'], model:['Retention / Model & Data','Can we trust the risk scores?'], help:['Retention / How to Use','How to use Retention Desk'], queue:['Retention / Risk Queue','Clients at risk of leaving'], client:['Retention / Client 360','Client record'], offers:['Retention / Offers','Do retention offers work?'], lost:['Retention / Lost Clients','Clients who left'] };
    Object.assign(base, { crumb: crumbs[st.screen][0], title: crumbs[st.screen][1] });
    const M = this.M;
    if (!M) return Object.assign(base, { firm:[], isOverview:false, isHelp:false, isModel:false, roleOpts:[], roleName:'', roleSub:'', loading:true, isQueue:false, isClient:false, isOffers:false, isLost:false, views:[], legend:[], qMinH:733.6, nRowsL:'5,000', asOfL:'', lostRange:'', lost20L:'', lostAmtL:'', legBar:'transparent', q:st.q, onSearch:()=>{}, showResults:false, results:[], resultNote:'', msgs:[], suggest:[], draft:'', onDraft:()=>{}, onDraftKey:()=>{}, send:()=>{} });

    const fmtM = v => '$' + (v / 1e6).toFixed(1) + 'M';
    const firmActive = M.C.filter(c => !c.att);
    const firm = [ { label:'Active clients', value: firmActive.length.toLocaleString() }, { label:'Active AUM', value: fmtM(firmActive.reduce((s, c) => s + c.aum, 0)) }, { label:'Clients lost since ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+M.d.meta.attrMin.slice(5,7) - 1] + ' ' + M.d.meta.attrMin.slice(0,4), value: (M.C.length - firmActive.length).toLocaleString() } ];
    base.firm = firm;
    const npsL = v => ({ Promotors:'Promoter', Passives:'Passive', Detractors:'Detractor' })[v] || v;
    const touchL = v => v.replace('Less < 5 Days','Under 5 days').replace('Between 5-10 Days','5–10 days').replace('More > 10 Days','Over 10 days');
    const outL = v => v.replace(' Percent','%').replace('Between ','').replace('Less than ','Under ').replace('More than ','Over ').replace('10-30','10–30');
    const fmtK = v => v >= 1e6 ? fmtM(v) : '$' + Math.round(v / 1e3) + 'K';
    const pct = v => Math.round(v * 100) + '%';
    const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const dt = s => { if (!s) return '—'; const [y,m,dd] = s.split('-'); return MON[+m-1] + ' ' + (+dd) + ', ' + y; };
    const asOfL = dt(M.d.meta.asOf), nRowsL = M.C.length.toLocaleString(), lostAll0 = M.C.filter(c => c.att), lostN = lostAll0.length, lostNoDate = lostAll0.filter(c => !c.attr).length, lostAmt = M.C.filter(c => c.att && c.lost != null), lost20 = lostAmt.filter(c => Math.abs(c.lost - 0.2 * c.aum) < 1).length, monL = x => MON[+x.slice(5,7) - 1] + ' ' + x.slice(0,4);
    const path = pts => pts.map((p,i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const scale = (vals, x0, x1, y0, y1, mn, mx) => vals.map((v, i) => [x0 + (x1 - x0) * i / (vals.length - 1), y1 - (v - mn) / (mx - mn) * (y1 - y0)]);
    const bandOf = age => Math.min(4, Math.floor(age / 30));
    const bandLabels = ['0–29','30–59','60–89','90–119','120+'];
    const select = id => () => this.setState({ sel:id, screen:'queue' });
    const openFullFor = id => () => this.setState({ sel:id, screen:'client', q:'' });

    // filters + saved views
    const segName = st.seg === 'All segments' ? null : st.seg, typeName = st.type === 'All client types' ? null : st.type;
    const segOpts = ['All segments','High Net Worth','Mass Affluent','Millennial','New'].map(v => ({ v, sel: v === st.seg }));
    const typeOpts = ['All client types','Active Customer','Dormant','New Customer','One Time Investor'].map(v => ({ v, sel: v === st.type }));
    const bandOpts = [{ v:-1, label:'All, 0–119' }].concat([0,1,2,3].map(i => ({ v:i, label: bandLabels[i] }))).map(o => ({ v:o.v, label:o.label, sel: o.v === st.band }));
    const sortOpts = [['risk','AUM at risk'],['prob','Chance of leaving'],['aum','AUM'],['newest','Newest first']].map(([v,l]) => ({ v, label:l, sel: v === st.sort }));
    const viewsDef = [
      { k:'high', label:'High chance, 75%+', seg:'All segments', band:-1, sort:'risk', prob:0.75 },
      { k:'peak', label:'Peak window, days 60–89', seg:'All segments', band:2, sort:'aum' },
      { k:'hnw', label:'High Net Worth in window', seg:'High Net Worth', band:-1, sort:'risk' },
      { k:'new', label:'Joined in the last 30 days', seg:'All segments', band:0, sort:'aum' },
      { k:'big', label:'Window clients over $500K', seg:'All segments', band:-1, sort:'aum', min:500000 }
    ];
    const views = viewsDef.map(v => { const n = M.win.filter(c => (v.seg === 'All segments' || c.seg === v.seg) && (v.band < 0 || bandOf(c.age) === v.band) && (!v.min || c.aum >= v.min) && (!v.prob || c.prob >= v.prob)).length; const on = st.view === v.k; return { label:v.label, count:n, fg: on ? s.text : s.body, bg: on ? s.navActive : 'transparent', go: () => this.setState({ screen:'queue', seg:v.seg, type:'All client types', band:v.band, sort:v.sort, page:0, view:v.k, minAum: v.min || 0 , minProb: v.prob || 0}) }; });

    // firm overview (computed from the dataset)
    const okc = c => !(c.att && !c.attr) && !(c.attr && c.attr < c.join);
    const ovRaw = this._ov || (this._ov = M.d.months.map(m => { const [y, mm] = m.split('-').map(Number); let e = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0,10); if (e > M.d.meta.asOf) e = M.d.meta.asOf; let aN = 0, aA = 0, inA = 0, inN = 0, outA = 0, outN = 0; M.C.forEach(c => { if (c.join <= e && (!c.attr || c.attr > e) && !(c.att && !c.attr)) { aN++; aA += c.aum; } if (c.join.slice(0,7) === m) { inN++; inA += c.aum; } if (c.attr && c.attr.slice(0,7) === m && okc(c)) { outN++; outA += c.aum; } }); return { m, aN, aA, inA, inN, outA, outN }; }));
    const ovMax = Math.ceil(Math.max(...ovRaw.map(r => r.aA)) / 2e8) * 2e8;
    const oX = i => 56 + i * (714 / (ovRaw.length - 1)), oY = v => 278 - v / ovMax * 264;
    const ovPts = ovRaw.map((r, i) => [oX(i), oY(r.aA)]);
    const last12 = ovRaw.filter(r => r.m >= '2025-11' && r.m <= '2026-10');
    const in12 = last12.reduce((s0, r) => s0 + r.inA, 0), out12 = last12.reduce((s0, r) => s0 + r.outA, 0);
    const yr = ovRaw.find(r => r.m === '2025-11'), nowO = ovRaw[ovRaw.length - 1];
    const fMax = Math.ceil(Math.max(...ovRaw.map(r => Math.max(r.inA, r.outA))) / 2e7) * 2e7, fY = v => 327 - v / fMax * 313;
    const tickF = (i, m) => ({ x: oX(i), label: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m.slice(5) - 1] + (m.slice(5) === '01' || i === 0 ? ' ' + m.slice(2,4) : '') });
    const qOf = j => j.slice(0,4) + ' Q' + (Math.floor((+j.slice(5,7) - 1) / 3) + 1);
    const retG = {}; M.C.filter(c => okc(c) && c.join < '2026-07-01').forEach(c => { const k = qOf(c.join); const g = retG[k] || (retG[k] = { n:0, left:0 }); g.n++; if (c.attr && (new Date(c.attr) - new Date(c.join)) / 864e5 < 120) g.left++; });
    const ov = { aumNow: fmtM(nowO.aA), aumDelta: (nowO.aA >= yr.aA ? '+' : '−') + fmtM(Math.abs(nowO.aA - yr.aA)) + ' since Nov 2025',
      line: path(ovPts), area: path(ovPts) + ' L' + oX(ovRaw.length - 1) + ',278 L56,278 Z',
      pts: ovRaw.map((r, i) => ({ x: oX(i), y: oY(r.aA), tip: r.m + ': ' + r.aN.toLocaleString() + ' active clients, ' + fmtM(r.aA) })),
      grid: [0, .25, .5, .75, 1].map(k => ({ y: oY(k * ovMax), ty: oY(k * ovMax) + 4, v: '$' + Math.round(k * ovMax / 1e6) + 'M' })),
      ticks: ovRaw.map((r, i) => ({ i, m: r.m })).filter(o => (+o.m.slice(5)) % 3 === 1).map(o => tickF(o.i, o.m)),
      tiles: [ { label:'Net new AUM', period:'Nov 2025–Oct 2026', value: (in12 - out12 >= 0 ? '+' : '−') + fmtM(Math.abs(in12 - out12)), fg: in12 >= out12 ? t.greenText : t.redText, sub: 'AUM joined minus AUM of clients who left' },
               { label:'AUM joined', period:'Nov 2025–Oct 2026', value: fmtM(in12), fg: t.text, sub: last12.reduce((s0, r) => s0 + r.inN, 0).toLocaleString() + ' new clients' },
               { label:'AUM of clients who left', period:'Nov 2025–Oct 2026', value: fmtM(out12), fg: t.text, sub: last12.reduce((s0, r) => s0 + r.outN, 0).toLocaleString() + ' clients. 20% of this counts as lost' } ],
      flowTitle: 'Nov 2025–Oct 2026: for every $100 of AUM that joined, $' + Math.round(out12 / in12 * 100) + ' left',
      b12: (() => { const a = ovRaw.findIndex(r => r.m === '2025-11'), b = ovRaw.findIndex(r => r.m === '2026-10'); return { x: oX(a) - 16, w: oX(b) - oX(a) + 32, lx: (oX(a) + oX(b)) / 2 }; })(),
      bars: ovRaw.map((r, i) => ({ x1: oX(i) - 12, x2: oX(i) + 1, y1: fY(r.inA), h1: 327 - fY(r.inA), y2: fY(r.outA), h2: 327 - fY(r.outA), op: r.m >= '2026-08' ? 0.45 : 1, tip: r.m + ': ' + fmtM(r.inA) + ' joined, ' + fmtM(r.outA) + ' left' })),
      fgrid: [0, .5, 1].map(k => ({ y: fY(k * fMax), ty: fY(k * fMax) + 4, v: '$' + Math.round(k * fMax / 1e6) + 'M' })),
      fticks: ovRaw.map((r, i) => ({ i, m: r.m })).filter(o => (+o.m.slice(5)) % 3 === 1).map(o => tickF(o.i, o.m)),
      ret: Object.keys(retG).sort().map(k => { const g = retG[k], v = (g.n - g.left) / g.n; return { q:k, v: Math.round(v * 100) + '%', w: (v * 100).toFixed(1) + '%', n: g.n.toLocaleString() }; }) };
    // model backtest (computed from the dataset)
    const btRaw = this._bt || (this._bt = (() => { const Bd = M.RT.bands; const bi = v => { let i = 0; Bd.forEach((x, k) => { if (v >= x) i = k; }); return i; }; const left = c => c.attr && (new Date(c.attr) - new Date(c.join)) / 864e5 < 120 ? 1 : 0; const tr = M.C.filter(c => okc(c) && c.join < '2025-10-01'), te = M.C.filter(c => okc(c) && c.join >= '2025-10-01' && c.join < '2026-06-01'); const rows = [0,1,2,3,4].map(b => { const a = tr.filter(c => bi(c.aum) === b), z = te.filter(c => bi(c.aum) === b); return { b, na:a.length, ra: a.reduce((s0, c) => s0 + left(c), 0) / a.length, nz: z.length, rz: z.length ? z.reduce((s0, c) => s0 + left(c), 0) / z.length : null }; }); const exp = te.reduce((s0, c) => s0 + rows[bi(c.aum)].ra, 0), act = te.reduce((s0, c) => s0 + left(c), 0); const big = te.filter(c => c.aum >= 100000); return { rows, exp, act, ntr: tr.length, nte: te.length, big: big.length, bigLeft: big.reduce((s0, c) => s0 + left(c), 0) }; })());
    const bandNames = ['Under $50K','$50K–100K','$100K–150K','$150K–250K','$250K+'];
    const bt = { title: 'Score check: rates from earlier clients predicted ' + Math.round(btRaw.exp).toLocaleString() + ' departures among later clients. ' + btRaw.act.toLocaleString() + ' happened',
      sub: 'Leave rates by AUM band come from the ' + btRaw.ntr.toLocaleString() + ' clients who joined before Oct 2025. They were checked against the ' + btRaw.nte.toLocaleString() + ' who joined from Oct 2025 to May 2026, who are all now past day 120. The live scores use all clients and also split by 30-day stage.',
      rows: btRaw.rows.map(r => { const gap = r.rz == null ? null : r.rz - r.ra; return { band: bandNames[r.b], na: r.na.toLocaleString(), ra: Math.round(r.ra * 100) + '%', nz: r.nz.toLocaleString(), rz: r.rz == null ? '—' : Math.round(r.rz * 100) + '%', verdict: gap == null ? 'No later clients' : Math.abs(gap) < 0.03 ? 'Held up' : gap < 0 ? 'Overstated by ' + Math.round(-gap * 100) + ' pts' : 'Understated by ' + Math.round(gap * 100) + ' pts', fg: gap == null ? t.muted : Math.abs(gap) < 0.03 ? t.greenText : t.amberText }; }),
      callout: 'None of the ' + btRaw.big.toLocaleString() + ' clients with $100K or more who joined Oct 2025–May 2026 left by day 120. Either these clients are staying, so their risk looks too high, or recent departures aren’t recorded yet. Until we know, treat High and Medium scores on $100K+ accounts as an upper limit.' };
    const defs = [ ['AUM at risk','AUM × chance of leaving. It sorts the queue so the most money at risk comes first, not just the highest chance.'], ['Chance of leaving','Share of past clients with the same AUM band and 30-day stage since joining who left before day 120.'], ['Tiers','High is 75% and over, Medium 50–74%, Low under 50%.'], ['120-day window','Active clients in their first 120 days. 99.3% of clients who left did so in this window.'], ['Peak window','Days 60 to 89, the 30 days with the highest leave rate (22.1% of clients still active at day 60).'], ['Active AUM','Total AUM of clients who haven’t left.'], ['AUM lost','Recorded as 20% of the client’s AUM in ' + lost20.toLocaleString() + ' of ' + lostAmt.length.toLocaleString() + ' cases, so it’s a rule, not a measured outflow.'], ['Status','Not contacted until a call is logged. No answer or a voicemail makes it Contacted, and a follow-up date makes it Follow-up. Both count as In progress. Reached, staying makes it Retained.'], ['Saved calls','Kept for 7 days. Only the person who saved them can see them. Outcomes and notes come from fixed lists.'], ['Ask the Data limits','25 typed questions per person a day, 60 an hour per network, 500 a day in total. Resets at 4pm Pacific (5pm in summer). Questions are not stored.'], ['Days since joining','Days from joining to ' + asOfL + ', the latest date on record.'] ].map(([k, v]) => ({ k, v }));
    const notes = [ ['Advisors can’t be grouped',M.d.meta.advisorDistinct.toLocaleString() + ' advisor names across ' + nRowsL + ' clients, so most advisors have just one client.'], ['NPS score and NPS type do not match','518 of 1,034 promoters score below 50, and 1,250 of 2,460 detractors score above 50. Only NPS Type is shown.'], ['Left before joining','40 clients have a leave date before their join date, and one client marked as left has no date. They aren’t counted in the rates.'], ['Recorded departures drop after July 2026','91 in July, then 62, 27 and 18 from Aug to Oct. Small accounts also almost stopped joining. Either could explain it: fewer small accounts, or late recording.'], ['AUM lost is a fixed 20%','AUM lost is exactly 20% of AUM in ' + lost20.toLocaleString() + ' of ' + lostAmt.length.toLocaleString() + ' cases.'], ['Call history','Calls are only logged from the Log a Call panel onward, so we cannot measure the effect of calls yet.'] ].map(([k, v]) => ({ k, v }));
    // search (all 5,000)
    const q = st.q.trim().toLowerCase();
    const res = q.length >= 2 ? M.C.filter(c => c.name.toLowerCase().includes(q) || String(c.id).includes(q)) : [];
    const results = res.slice(0, 8).map(c => ({ name:c.name, sub: c.id + ', ' + c.seg + ', ' + fmtK(c.aum), status: c.att ? 'Left' : (c.age < 120 ? 'In window' : 'Active'), chipBg: c.att ? t.chipBg : (c.age < 120 ? t.badgeBg : t.chipBg), chipFg: c.att ? t.muted : (c.age < 120 ? t.badgeFg : t.text), open: openFullFor(c.id) }));
    const resultNote = q.length < 2 ? '' : (res.length ? res.length.toLocaleString() + ' match' + (res.length === 1 ? '' : 'es') + (res.length > 8 ? ', showing 8' : '') : 'No clients match "' + st.q + '"');

    // hero trend (real): AUM held by clients in their first 120 days, month end
    const ser = st.range === '12m' ? M.series.slice(-13) : M.series;
    const amax = Math.ceil(Math.max(...ser.map(s => s.aum)) / 5e7) * 5e7;
    const hp = scale(ser.map(s => s.aum), 52, 770, 16, 206, 0, amax);
    const heroLine = path(hp), heroArea = heroLine + ' L770,206 L52,206 Z';
    const heroPts = hp.map((p, i) => ({ x:p[0], y:p[1], r: i === hp.length - 1 ? 5 : 0, tip: ser[i].m + (i === hp.length - 1 ? ' (to 2 Nov)' : '') + ': ' + ser[i].n + ' clients, ' + fmtM(ser[i].aum) }));
    const gstep = amax / 4; const heroGrid = [0,1,2,3,4].map(k => { const v = k * gstep; const y = 206 - v / amax * 190; return { y, ty: y + 4, label: '$' + Math.round(v / 1e6) + 'M' }; });
    const tickIdx = ser.map((s, i) => i).filter(i => st.range === '12m' ? i % 2 === 0 : (+ser[i].m.slice(5)) % 3 === 1);
    const heroTicks = tickIdx.map(i => ({ x: hp[i][0], label: MON[+ser[i].m.slice(5) - 1] + (ser[i].m.slice(5) === '01' || i === 0 ? ' ' + ser[i].m.slice(2,4) : '') }));
    const bi = ser.findIndex(s => s.m === '2026-08'); const band = bi > 0 ? { x: hp[bi][0] - 12, w: 770 - hp[bi][0] + 12, tx: hp[bi][0] - 6, lx: hp[bi][0] - 18 } : { x:0, w:0, tx:0, lx:0 };
    const nowS = M.series[M.series.length - 1], yearAgo = M.series[M.series.length - 13];
    const winRisk = M.win.reduce((s, c) => s + c.prob * c.aum, 0), winBig = M.win.filter(c => c.aum >= 250000).reduce((s, c) => s + c.aum, 0);
    const caveat = 'Note: recent $100K+ clients haven’t left as predicted';
    const heroNote = 'Based on how often past clients with similar AUM left at the same stage. ' + Math.round(winBig / nowS.aum * 100) + '% of window AUM is in $250K+ accounts, which almost never leave.';
    const riskValue = fmtM(winRisk), exposureLine = 'of ' + fmtM(nowS.aum) + ' held by ' + nowS.n + ' clients in the window (' + (nowS.aum >= yearAgo.aum ? '+' : '−') + Math.round(Math.abs(nowS.aum / yearAgo.aum - 1) * 100) + '% vs Nov 2025)';
    const highN2 = M.win.filter(c => c.prob >= 0.75).length, highLabel = highN2 + ' clients with a high chance of leaving';
    const openHigh = () => this.setState({ screen:'queue', seg:'All segments', type:'All client types', band:-1, minAum:0, minProb:0.75, sort:'risk', page:0, view:'high' });
    const heroValue = fmtM(nowS.aum), heroDelta = (nowS.aum >= yearAgo.aum ? '+' : '−') + Math.round(Math.abs(nowS.aum / yearAgo.aum - 1) * 100) + '% vs Nov 2025';
    const ranges = [['12m','12M'],['all','All']].map(([k,l]) => ({ label:l, on: st.range === k ? 'true':'false', bg: st.range === k ? t.line : 'transparent', fg: st.range === k ? t.text : t.muted, go: () => this.setState({ range:k }) }));

    // tiles with real sparklines
    const spark = vals => { let mn = Math.min(...vals), mx = Math.max(...vals); if (mx - mn < mx * 0.12) { const mid = (mx + mn) / 2; mn = mid - mx * 0.06; mx = mid + mx * 0.06; } return scale(vals, 5, 115, 5, 43, mn, mx); };
    const full = M.series.slice(0, -1);
    const winN = M.series.map(s => s.n), attrN = full.map(s => s.attr), joinN = full.map(s => s.joins);
    const avgAttr = Math.round(full.slice(9, 21).reduce((s, x) => s + x.attr, 0) / 12);
    const avgJoin = Math.round(full.slice(-12).reduce((s, x) => s + x.joins, 0) / 12);
    const tdefs = [
      { label:'Clients in window', period:'Days 0–119, ' + asOfL, value: String(nowS.n), delta: (nowS.n - yearAgo.n >= 0 ? '+' : '') + (nowS.n - yearAgo.n) + ' vs Nov 2025', deltaColor:t.body, color:t.blue, vals:winN },
      { label:'Departures / month', period:'Avg Jul 2025–Jun 2026', value: '~' + avgAttr, delta: 'Aug–Oct 2026: 62, 27, 18', deltaColor:t.muted, color:t.blue, vals:attrN },
      { label:'New clients / month', period:'Avg last 12 months', value: '~' + avgJoin, delta: 'Oct 2026: ' + full[full.length - 1].joins + (full[full.length - 1].joins > avgJoin ? ', above average' : ''), deltaColor: full[full.length - 1].joins > avgJoin ? t.greenText : t.body, color:t.blue, vals:joinN }
    ];
    const tiles = tdefs.map(k => { const p = spark(k.vals); const e = p[p.length - 1]; return Object.assign({}, k, { spark: path(p), ex: e[0], ey: e[1] }); });

    // queue
    let list = M.win.filter(c => (!segName || c.seg === segName) && (!typeName || c.type === typeName) && (st.band < 0 || bandOf(c.age) === st.band) && (!st.minAum || c.aum >= st.minAum) && (!st.minProb || c.prob >= st.minProb));
    const sorters = { risk:(a,b) => b.prob * b.aum - a.prob * a.aum, prob:(a,b) => b.prob - a.prob || b.aum - a.aum, aum:(a,b) => b.aum - a.aum, newest:(a,b) => a.age - b.age };
    list = list.slice().sort(sorters[st.sort]);
    const caseOf = id => st.cases[id] || { status:'Not contacted', mine:false, log:[], next:'' };
    const today = '2026-11-02';
    const isDue = cs => cs.next && cs.next <= today;
    const stMatch = { all:() => true, open:cs => cs.status === 'Not contacted', progress:cs => cs.status === 'Contacted' || cs.status === 'Follow-up', due:cs => cs.status === 'Follow-up', mine:cs => cs.mine, retained:cs => cs.status === 'Retained' };
    const statusTabs = [['all','All'],['open','Not contacted'],['progress','In progress'],['retained','Retained'],['mine','Assigned to me']].map(([k,l]) => { const on = st.statusF === k; return { label:l, n: list.filter(c => stMatch[k](caseOf(c.id))).length.toLocaleString(), on: on?'true':'false', bd: on ? t.blue : 'transparent', fg: on ? t.text : t.body, fw: on ? 600 : 400, go: () => this.setState({ statusF:k, page:0 }) }; });
    const listAll = list;
    list = list.filter(c => stMatch[st.statusF](caseOf(c.id)));
    const stStyle = s0 => s0 === 'Retained' ? { fg:t.greenText, bd:t.green, bg:'transparent' } : s0 === 'Follow-up' ? { fg:t.amberText, bd:t.amberBd, bg:'transparent' } : s0 === 'Contacted' ? { fg:t.blueText, bd:t.blueLine, bg:'transparent' } : { fg:t.muted, bd:t.line, bg:'transparent' };
    const setCases = (ids, fn) => { const cs = Object.assign({}, st.cases); ids.forEach(id => { cs[id] = fn(Object.assign({ status:'Not contacted', mine:false, log:[], next:'' }, cs[id] || {})); }); this.setState({ cases: this.persist(cs) }); };
    const pickedIds = Object.keys(st.picked).filter(k => st.picked[k]).map(Number);
    const csvOf = rows => { const head = ['rank','client_id','client','segment','client_type','aum','aum_at_risk','chance_of_leaving','days_since_joining','status']; const esc = v => '"' + String(v).replace(/"/g, '""') + '"'; return [head.join(',')].concat(rows.map((c, i) => [i + 1, c.id, c.name, c.seg, c.type, Math.round(c.aum), Math.round(c.prob * c.aum), Math.round(c.prob * 100) + '%', c.age, caseOf(c.id).status].map(esc).join(','))).join('\n'); };
    const download = (rows, name) => { try { const url = URL.createObjectURL(new Blob([csvOf(rows)], { type:'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) {} };
    const per = 12, pages = Math.max(1, Math.ceil(list.length / per)), page = Math.min(st.page, pages - 1);
    const hs = {}; [['aum','aum'],['risk','risk'],['prob','prob'],['newest','newest']].forEach(([k]) => { const on = st.sort === k; hs[k] = { aria: on ? 'descending' : 'none', fg: on ? t.text : t.muted, fw: on ? 600 : 500, arrow: on ? (k === 'newest' ? ' ↑' : ' ↓') : '', go: () => this.setState({ sort:k, page:0 }) }; });
    const cur = (st.sel && M.byId[st.sel]) || list[0] || M.win[0];
    const tri = 'M5 0l5 9H0z', circ = 'M5 1a4 4 0 110 8 4 4 0 010-8z';
    const abL = ['under $50K','$50K–100K','$100K–150K','$150K–250K','$250K+'];
    const why = c => abL[c.ab].charAt(0).toUpperCase() + abL[c.ab].slice(1) + ', day ' + c.age;
    const riskMax = Math.max(1, ...list.map(c => c.prob * c.aum));
    const tierOf = p => p >= 0.75 ? { l:'High', bg:t.hiBg, fg:t.hiFg, bd:t.hiBg, bw:'1px', bar:t.peak, txt:t.redText } : p >= 0.5 ? { l:'Medium', bg:t.medBg, fg:t.medFg, bd:t.medBd, bw:'1px', bar:t.peak, txt:t.medFg } : { l:'Low', bg:t.lowBg, fg:t.muted, bd:t.lowBg, bw:'1px', bar:t.peak, txt:t.text };
    const queue = list.slice(page * per, page * per + per).map((c, k) => { const hi = c.prob >= 0.4; const r = c.prob * c.aum, tr = tierOf(c.prob), top = st.sort === 'risk' && page === 0 && k < 3; const cs = caseOf(c.id), ss = stStyle(cs.status); return { picked: !!st.picked[c.id], toggle: () => this.setState({ picked: Object.assign({}, st.picked, { [c.id]: !st.picked[c.id] }) }), status: cs.status, stFg: ss.fg, stBd: ss.bd, stBg: ss.bg, mineShow: cs.mine ? 'block' : 'none', rank: (page * per + k + 1).toLocaleString(), peakShow: (c.age >= 60 && c.age <= 89) ? 'inline-block' : 'none', riskL: fmtK(r), riskW: (r / riskMax * 100).toFixed(1) + '%', riskBar: t.blue, riskFg: top ? t.text : t.body, riskFw: top ? 700 : 500, tierL: tr.l, tierBg: tr.bg, tierFg: tr.fg, tierBd: tr.bd, tierBw: tr.bw, name:c.name, sub: (c.seg === 'High Net Worth' ? 'HNW' : c.seg) + ', ' + c.type, seg: c.seg === 'High Net Worth' ? 'HNW' : c.seg, segFull: c.seg, aumL:fmtK(c.aum), trackW: Math.min(110, c.age / 120 * 110).toFixed(1), trackDot: t.blue, trackAria: 'Day ' + c.age + ' of 120', probL: pct(c.prob), probFg: hi ? t.amberText : t.text, glyph: hi ? tri : circ, glyphFill: hi ? t.amber : t.faint, why: why(c), age: c.age, rowBg: c.id === cur.id ? t.rowSel : 'transparent', pick: select(c.id) }; });
    const filt = []; if (segName) filt.push(segName); if (typeName) filt.push(typeName); if (st.band >= 0) filt.push('days ' + bandLabels[st.band]); if (st.minAum) filt.push('over $500K'); if (st.minProb) filt.push('high chance only');
    const sortLabel = { risk:'AUM at risk', prob:'chance of leaving', aum:'AUM', newest:'newest first' }[st.sort];
    const queueNote = list.length.toLocaleString() + ' clients' + (filt.length ? ', ' + filt.join(', ') : '') + ', sorted by ' + sortLabel;

    // detail panel (selected client)
    const bandHz = ab => { const pp = M.RT.table[M.RT.labels[ab]].p; const S = k => k >= 4 ? 1 : 1 - pp[k]; const h = [0,1,2,3].map(k => S(k + 1) > 0 ? (1 - S(k) / S(k + 1)) * 100 : 100); h.push(pp[4] * 100); return h.map(v => Math.max(0, Math.round(v * 10) / 10)); };
    const HZ = bandHz(cur.ab), hzMax = Math.max(10, Math.ceil(Math.max(...HZ) / 10) * 10 * 1.1);
    const cx = day => day / 150 * 340, cy = v => 100 - v / hzMax * 88;
    const stepPts = []; HZ.forEach((v, i) => { stepPts.push([cx(i * 30), cy(v)]); stepPts.push([cx(i * 30 + 30), cy(v)]); });
    const curveLine = path(stepPts), curveArea = curveLine + ' L340,100 L0,100 Z';
    const cb = bandOf(cur.age);
    const d = { name:cur.name, meta: cur.id + ', ' + cur.seg + ', ' + cur.type + ', joined ' + dt(cur.join), age: cur.age,
      chip: cur.att ? 'Left' : tierOf(cur.prob).l + ', ' + pct(cur.prob) + ' chance', chipFg: cur.att ? t.muted : tierOf(cur.prob).fg, chipBg: cur.att ? t.chipBg : tierOf(cur.prob).bg, chipBd: cur.att ? t.line : tierOf(cur.prob).bd, chipBw: cur.att ? '1px' : tierOf(cur.prob).bw, tierC: cur.att ? t.neutral : tierOf(cur.prob).bar,
      tiles: [{ label:'AUM', value:fmtK(cur.aum), fg:t.text }, { label:'Days since joining', value:String(cur.age), fg: t.text }, { label:'NPS type', value:npsL(cur.npsType), fg:t.text }],
      mx: cx(Math.min(149, cur.age)), my: cy(HZ[Math.min(4, cb)]), markTip: 'Day ' + cur.age,
      stages: M.RT.table[M.RT.labels[cur.ab]].p.map((v, i) => ({ label: 'From ' + (i === 4 ? 'day 120' : 'day ' + (i * 30)) + (i === Math.min(4, cb) ? ' (now)' : ''), v: Math.round(v * 100) + '%', w: (v * 100) + '%', fill: i === Math.min(4, cb) ? tierOf(cur.prob).bar : t.neutral, fg: i === Math.min(4, cb) ? t.text : t.muted, fw: i === Math.min(4, cb) ? 600 : 400 })),
      bandL: abL[cur.ab],
      stageTitle: 'Chance of leaving for past ' + abL[cur.ab] + ' accounts',
      action: cur.att ? 'This client has left.' : (cur.prob >= 0.3 ? 'Day ' + cur.age + ', ' + abL[cur.ab] + ' account. ' + pct(cur.prob) + ' of similar past clients at this stage left before day 120, so this is a priority call.' : 'Day ' + cur.age + ', ' + abL[cur.ab] + ' account. Only ' + pct(cur.prob) + ' of similar past clients at this stage left, so watch rather than call.'),
      fields: [['Engagement',cur.eng],['Last touch point',touchL(cur.touch)],['Money outflow',outL(cur.outflow)],['Wallet income',cur.wallet],['Retention offer',cur.offer],['Advisor',cur.advisor]].map(([k,v]) => ({ k, v })), };
    const curCase = caseOf(cur.id);
    d.status = curCase.status; d.stFg = stStyle(curCase.status).fg;
    d.actCount1 = curCase.log.length > 1 ? curCase.log.length + ' calls, latest shown' : (curCase.log.length ? '1 call' : '');
    d.actCount = curCase.log.length ? (curCase.log.length === 1 ? '1 call' : curCase.log.length + ' calls, latest 2 shown') : '';
    d.actJust = curCase.log.length ? 'flex-start' : 'center';
    d.activity = curCase.log.length ? curCase.log.slice().reverse().slice(0, 2).map(x => ({ when: x.when, what: x.outcome, sub: [x.next ? 'Follow up ' + dt(x.next) : '', x.note].filter(Boolean).join('. ') || 'No note' })) : [{ when:'—', what:'No calls logged yet', sub:'Joined ' + dt(cur.join) }];
    const outcomeMap = { 'Reached, staying':'Retained', 'Reached, still at risk':'Follow-up', 'No answer':'Contacted', 'Left voicemail':'Contacted' };
    const outcomeOpts = [{ v:'', label:'Choose outcome' }].concat(Object.keys(outcomeMap).map(v => ({ v, label:v }))).map(o => Object.assign(o, { sel: o.v === st.fOutcome }));
    const saveCall = () => { if (!st.fOutcome) return this.setState({ fErr:'Choose an outcome first.' }); if (st.fOutcome === 'Reached, still at risk' && !st.fNext) return this.setState({ fErr:'Add a follow-up date for a client who is still at risk.' });
      this.act({ kind:'call', ids:[cur.id], outcome:st.fOutcome, follow_up:st.fNext, note:st.fNote, assign: !!(st.fMine || st.role === 'advisor'), patch:{ fNote:'', fNext:'', fOutcome:'', fErr:'', fMine:false } }); };

    const logReview = () => this.act({ kind:'review', ids:[cur.id] });
    // coverage planner (arithmetic only)
    const byRisk = M.win.slice().sort((a, b) => b.prob * b.aum - a.prob * a.aum);
    const totRisk = byRisk.reduce((s, c) => s + c.prob * c.aum, 0);
    const top = byRisk.slice(0, st.n);
    const covRisk = top.reduce((s, c) => s + c.prob * c.aum, 0);
    const covPct = Math.round(covRisk / totRisk * 100) + '%', covW = (covRisk / totRisk * 100).toFixed(1) + '%', covLeavers = '~' + Math.round(top.reduce((s, c) => s + c.prob, 0));
    const winCount = byRisk.length, covAmt = fmtM(covRisk) + ' of ' + fmtM(totRisk), totLeavers = '~' + Math.round(byRisk.reduce((s, c) => s + c.prob, 0));
    const cum = [0]; byRisk.forEach((c, i) => cum.push(cum[i] + c.prob * c.aum));
    const cX = k => 40 + k / winCount * 256, cY = v => 124 - v / totRisk * 116;
    const covPts = []; for (let k = 0; k <= winCount; k += Math.max(1, Math.floor(winCount / 120))) covPts.push([cX(k), cY(cum[k])]); covPts.push([cX(winCount), cY(cum[winCount])]);
    const covLine = path(covPts), covArea = covLine + ' L296,124 L40,124 Z';
    const covX = cX(Math.min(st.n, winCount)), covY = cY(cum[Math.min(st.n, winCount)]);
    const covGrid = [0, 0.5, 1].map(k => ({ y: cY(k * totRisk), ty: cY(k * totRisk) + 3, v: Math.round(k * 100) + '%' }));

    // bottom row (real)
    const bins = Array.from({ length:12 }, (_, i) => M.win.filter(c => Math.floor(c.age / 10) === i));
    const hmax = Math.max(...bins.map(b => b.length));
    const hist = bins.map((b, i) => { const h = b.length / hmax * 186; const x = 8 + i * 25.5; return { x, cx: x + 11, y: 206 - h, h, fill: (i >= 6 && i <= 8) ? t.peak : t.neutral, label: i % 3 === 0 ? String(i * 10) : '', tip: 'Days ' + (i * 10) + '–' + (i * 10 + 9) + ': ' + b.length + ' clients (' + (b.length / M.win.length * 100).toFixed(1) + '% of the ' + M.win.length.toLocaleString() + ' in the window), ' + fmtM(b.reduce((s,c)=>s+c.aum,0)) + ' AUM' }; });
    const soonAll = M.win.filter(c => c.age >= 46 && c.age <= 59).sort((a, b) => b.prob * b.aum - a.prob * a.aum);
    const soonTitle = soonAll.length + ' clients enter the peak window in the next 14 days';
    const soon = soonAll.slice(0, 6).map(c => { const tr = tierOf(c.prob); return { name:c.name, age:c.age, inDays: 60 - c.age, risk: fmtK(c.prob * c.aum), tier: tr.l, p: pct(c.prob), bg: tr.bg, fg: tr.fg, bd: tr.bd, bw: tr.bw, pick: select(c.id) }; });
    const histLine = 8 + 6 * 25.5 - 2, histText = 8 + 6 * 25.5 + 3;
    const peakN = M.win.filter(c => bandOf(c.age) === 2).length;
    const histTitle = peakN + ' clients are in the peak window right now';
    const peakC = M.win.filter(c => bandOf(c.age) === 2), peakAum = peakC.reduce((a, c) => a + c.aum, 0), winAum = M.win.reduce((a, c) => a + c.aum, 0);
    const peakStats = [ { label:'Share of window', value: (peakN / M.win.length * 100).toFixed(1) + '%', sub: peakN + ' of ' + M.win.length.toLocaleString() + ' clients' }, { label:'AUM held', value: fmtM(peakAum), sub: (peakAum / winAum * 100).toFixed(1) + '% of window' }, { label:'AUM per client', value: fmtK(peakAum / peakN), sub: 'Window: ' + fmtK(winAum / M.win.length) } ];
    const ad = M.d.attrByDim;
    const tl = { 'Less < 5 Days':'Last touch <5 days', 'Between 5-10 Days':'Last touch 5–10 days', 'More > 10 Days':'Last touch >10 days' };
    const touch = [{ hdr:true, label:'By AUM', mt:'0' }].concat(M.d.attrByAUM.map(x => ({ row:true, label: x.v.replace('$250K and over','$250K+').replace(/^Under /,'Under '), v: x.rate + '%', w: x.rate + '%', fill: x.rate >= 50 ? t.peak : t.neutral })))
      .concat([{ hdr:true, label:'By days since last contact', mt:'10px' }]).concat(['Less < 5 Days','Between 5-10 Days','More > 10 Days'].map(k => ad['Last Touch Point'].find(x => x.v === k)).map(x => ({ row:true, label: { 'Less < 5 Days':'Under 5 days', 'Between 5-10 Days':'5–10 days', 'More > 10 Days':'Over 10 days' }[x.v], v: x.rate + '%', w: x.rate + '%', fill: t.neutral })));
    const pos = r => ((r - 30) / 40 * 100).toFixed(1) + '%';
    const dumb = ['High Net Worth','Mass Affluent','Millennial','New'].map(s => { const g = M.C.filter(c => c.seg === s); const no = g.filter(c => c.offer === 'None'), yes = g.filter(c => c.offer !== 'None'); const a = no.filter(c => c.att).length / no.length * 100, b = yes.filter(c => c.att).length / yes.length * 100; const lo = Math.min(a, b), hi = Math.max(a, b); return { label:s, a:pos(a), b:pos(b), lo:pos(lo), gap: ((hi - lo) / 40 * 100).toFixed(1) + '%', txt: a.toFixed(1) + '% vs ' + b.toFixed(1) + '%' }; });

    // client 360 screen (reused)
    const hz = HZ.map((v, i) => ({ pct: v, from: i * 30, to: i * 30 + 29 }));
    const curve = hz.map((b, i) => { const h = b.pct / hzMax * 128; const cxx = 75 + i * 104; const x = cxx - 24; return { x, cx:cxx, y:180 - h, h, ly:174 - h, v:b.pct + '%', label: i === 4 ? '120+' : b.from + '–' + b.to, fill: (!cur.att && i === cb) ? tierOf(cur.prob).bar : t.neutral }; });
    const markAge = cur.att ? Math.max(0, Math.round((new Date(cur.attr) - new Date(cur.join)) / 864e5)) : cur.age;
    const mBin = Math.min(4, Math.floor(markAge / 30)); const mx2 = curve[mBin].cx, my2 = curve[mBin].ly - 20;
    const simAll = M.win.filter(c => c.id !== cur.id && c.ab === cur.ab).sort((a, b) => b.prob * b.aum - a.prob * a.aum);
    const cl = { simTitle: simAll.length.toLocaleString() + ' other clients in the window with ' + abL[cur.ab] + ' AUM', simSub: 'Same AUM band, so the same past leave rates apply. Top 6 by AUM at risk', similar: simAll.slice(0, 6).map(c => { const tr = tierOf(c.prob); return { name:c.name, sub: c.type + ', joined ' + dt(c.join), aum: fmtK(c.aum), age: c.age, tier: tr.l, p: pct(c.prob), bg: tr.bg, fg: tr.fg, bd: tr.bd, status: caseOf(c.id).status, open: openFullFor(c.id) }; }), name:cur.name, idL:'Client ID ' + cur.id, meta: cur.seg + ', ' + cur.type + '. Joined ' + dt(cur.join) + '. Advisor ' + cur.advisor + ' (' + cur.tenure + ' years in industry)',
      status: cur.att ? 'Left on ' + dt(cur.attr) : (cur.age < 120 ? 'In risk window' : 'Active, past day 120'), statusBg: cur.att ? t.chipBg : (cur.age < 120 ? t.badgeBg : t.chipBg), statusFg: cur.att ? t.muted : (cur.age < 120 ? t.badgeFg : t.text),
      tiles: [ { label:'AUM', value:fmtK(cur.aum), sub:'assets with us', color:t.text }, { label: cur.att ? 'Days before leaving' : 'Days since joining', value:String(markAge), sub: cur.att ? 'from joining to leaving' : 'as of ' + asOfL, color:t.text }, { label: cur.att ? 'AUM lost' : 'Chance of leaving', value: cur.att ? (cur.lost != null ? fmtK(cur.lost) : '—') : pct(cur.prob), sub: cur.att ? 'counted as 20% of AUM' : 'based on similar past clients', color: cur.att ? t.text : tierOf(cur.prob).txt }, { label:'Appreciation', value: cur.appRate + '%', sub: fmtK(cur.appAmt) + ' amount', color:t.text }, { label:'Annual income', value: fmtK(cur.income), sub:'Wallet: ' + cur.wallet, color:t.text } ],
      curveTitle: cur.att ? 'Left after ' + markAge + ' days, ' + (markAge < 120 ? 'inside' : 'outside') + ' the 120-day window' : (cur.age < 120 ? 'Day ' + cur.age + ': ' + pct(cur.prob) + ' chance of leaving before day 120, based on past clients with similar AUM' : 'Past day 120: ' + pct(cur.prob) + ' of similar past clients left after this point'),
      curveSub: 'How many past ' + abL[cur.ab] + ' clients left in each 30-day stretch, out of those still here. 120+ covers any time after day 120. The marker shows this client.',
      mx: mx2, my2, mtx: mx2, manchor: 'middle', markLabel: (cur.att ? 'Left at day ' : 'Today, day ') + markAge,
      fields: [['Engagement',cur.eng],['Last touch point',touchL(cur.touch)],['Money outflow',outL(cur.outflow)],['NPS',npsL(cur.npsType) + ' (score ' + cur.npsScore + ')'],['Wallet income',cur.wallet],['Retention offer',cur.offer],['Client type',cur.type],['Segment',cur.seg]].map(([k,v]) => ({ k, v })) };

    // offers screen (reused)
    const offerTiles = M.d.offersAll.map(o => ({ offer: o.offer === 'None' ? 'No offer' : o.offer, rate:o.rate + '%', w:o.rate + '%', fill: o.offer === 'None' ? t.neutral : t.blue, sub: o.n.toLocaleString() + ' clients, ' + o.activeNow.toLocaleString() + ' still active' }));
    const offerGrid = ['None','Portfolio Review','Special Advisory Fee'].map(o => ({ offer: o === 'None' ? 'No offer' : o, cells: ['High Net Worth','Mass Affluent','Millennial','New'].map(s => { const r = M.d.offers.find(x => x.offer === o && x.seg === s); return { rate: r.rate + '%', n: r.n.toLocaleString() }; }) }));

    // lost screen (reused)
    const mo = M.d.monthly, lmax = 140, moTot = mo.reduce((a, m) => a + m.attr, 0);
    const lostBars = mo.map((m, i) => { const h = m.attr / lmax * 160; const x = 48 + i * 36.6; const [y, mm] = m.m.split('-'); return { x, cx:x + 14, y:180 - h, h, op: m.m >= '2026-08' ? 0.35 : 1, label: (+mm === 1 || i === 0) ? MON[+mm-1] + ' ' + y.slice(2) : ['J','F','M','A','M','J','J','A','S','O','N','D'][+mm-1], tip: m.m + ': ' + m.attr + ' clients left (' + (m.attr / moTot * 100).toFixed(1) + '% of all ' + moTot.toLocaleString() + ' leavers), ' + (m.lostAUM < 1e6 ? fmtK(m.lostAUM) : fmtM(m.lostAUM)) + ' AUM lost' }; });
    const lostGrid = [50,100].map(v => ({ y:180 - v / lmax * 160, ty:184 - v / lmax * 160, v:String(v) }));
    const lostKpis = [ { label:'Clients who left', value: lostN.toLocaleString(), sub: (lostN / M.C.length * 100).toFixed(1) + '% of all ' + nRowsL + ' clients' }, { label:'AUM lost', value:fmtM(M.d.meta.lostAUM), sub:'20% of each client’s AUM' }, { label:'Median days to leave', value:String(M.d.daysToAttr.median), sub:'middle half: 26 to 73 days' }, { label:'Left within 120 days', value:'99.3%', sub:'2,056 of 2,071 with complete dates' } ];
    const dAll = M.C.filter(c => c.att && c.attr && c.join).map(c => Math.round((new Date(c.attr) - new Date(c.join)) / 864e5));
    const dOk = dAll.filter(d => d >= 0).sort((a, b) => a - b), dNeg = dAll.length - dOk.length;
    const dMed = dOk[Math.floor((dOk.length - 1) / 2)];
    const dBins = Array.from({ length: 13 }, (_, i) => ({ b: i < 12 ? (i * 10) + '–' + (i * 10 + 9) : '120+', n: dOk.filter(d => i < 12 ? Math.floor(d / 10) === i : d >= 120).length }));
    const dmax = Math.max(...dBins.map(b => b.n));
    const daysBars = [];
    dBins.forEach((b, i) => { if (i === Math.min(12, Math.floor(dMed / 10))) daysBars.push({ mark:true, b: 'Day ' + dMed + ': half have left' }); daysBars.push({ row:true, b:b.b, n:b.n.toLocaleString(), pct: (b.n / dOk.length * 100).toFixed(1) + '%', w: (b.n / dmax * 100).toFixed(1) + '%' }); });
    const daysTitle = 'Half of leavers go within ' + dMed + ' days';
    const daysSub = 'Days from joining to leaving, in 10-day steps. % is the share of the ' + dOk.length.toLocaleString() + ' leavers with complete dates';
    const daysNote = dNeg.toLocaleString() + ' clients have a leave date before their join date and aren’t shown.';
    const lostAll = M.C.filter(c => c.att && c.lost != null).sort((a, b) => b.lost - a.lost);
    const lper = 9, lpages = Math.ceil(lostAll.length / lper), lp = Math.min(st.lostPage, lpages - 1);
    const lostRows = lostAll.slice(lp * lper, lp * lper + lper).map((c, k) => ({ rank: (lp * lper + k + 1).toLocaleString(), name:c.name, seg: c.seg === 'High Net Worth' ? 'HNW' : c.seg, lostL: c.lost < 1000 ? '$' + Math.round(c.lost).toLocaleString() : fmtK(c.lost), ...(() => { const dd = c.attr ? Math.round((new Date(c.attr) - new Date(c.join)) / 864e5) : null; return dd == null || dd < 0 ? { days:'—', daysFg: t.faint, daysTip: dd == null ? 'No leave date recorded' : 'Leave date is before the join date' } : { days: dd, daysFg: t.text, daysTip:'' }; })(), attrL: dt(c.attr), open: openFullFor(c.id) }));

    // agent (prototype, answers computed from data)
    const segsAll = M.d.segments.filter(s => s.seg !== 'All');
    const ENG = ['Low', 'Medium', 'High'];
    const segOrder = segsAll.slice().sort((a, b) => b.n - a.n).map(x => x.seg);
    const leaveHeat = () => ({ rows: segOrder, cols: ENG, values: segOrder.map(sg => ENG.map(e => { const g = M.C.filter(c => c.seg === sg && c.eng === e); return g.length ? Math.round(g.filter(c => c.att).length / g.length * 1000) / 10 : 0; })) });
    const TIERS = [['High', p => p >= 0.75], ['Medium', p => p >= 0.5 && p < 0.75], ['Low', p => p < 0.5]];
    const riskStack = () => { const rs = segOrder.map(sg => TIERS.map(([n, ok]) => M.win.filter(c => c.seg === sg && ok(c.prob)).reduce((x, c) => x + c.prob * c.aum, 0) / 1e6));
      const ord = segOrder.map((sg, i) => i).sort((a, b) => rs[b].reduce((x, y) => x + y, 0) - rs[a].reduce((x, y) => x + y, 0));
      return { labels: ord.map(i => segOrder[i]), series: TIERS.map(([n], j) => ({ name: n, values: ord.map(i => Math.round(rs[i][j] * 100) / 100) })) }; };
    const answers = [
      { q:'Who should we call this week?', a: () => { const tp = M.win.slice().sort((a,b) => b.prob * b.aum - a.prob * a.aum).slice(0,5); return 'These clients have the most AUM at risk in the 120-day window:\n' + tp.map((c,i) => (i+1) + '. ' + c.name + ', ' + fmtK(c.aum) + ', day ' + c.age + ', ' + pct(c.prob) + ' chance').join('\n'); }, f:'Fields: Join Date, Attrit?, AUM, Client.' },
      { q:'Do retention offers work?', a: () => 'We can’t tell yet. 45.1% of clients with a Portfolio Review left, 40.2% with a Special Advisory Fee and 41.6% with no offer. Offers have no date, so we can’t see if they came before a client left.', f:'Fields: Retention Offer, Attrit?. All 5,000 clients.' },
      { q:'Which segment lost the most AUM?', a: () => segsAll.slice().sort((a,b) => b.lostAUM - a.lostAUM).map(s => s.seg + ': ' + fmtM(s.lostAUM) + ' (' + s.attrited + ' clients)').join('\n') + '\nHigh Net Worth loses the most because it is the largest segment. Its leave rate (41.9%) is about the same as the others.', f:'Fields: Market Segment, Attrition (Total), Attrit?' },
      { q:'How much AUM is in the risk window?', a: () => nowS.n + ' active clients holding ' + fmtM(nowS.aum) + ' joined in the last 120 days. Based on similar past clients, about ' + Math.round(M.win.reduce((s,c)=>s+c.prob,0)) + ' of them and ' + fmtM(winRisk) + ' are at risk, because most of that AUM is in large accounts.', f:'Fields: Join Date, Attrition Date, AUM. As of 2 Nov 2026.' },
      { q:'What predicts who leaves?', a: () => 'AUM, by a wide margin: ' + M.d.attrByAUM.map(x => x.v + ' ' + x.rate + '%').join(', ') + '. Engagement, NPS, time since last contact, offers, income and tenure all sit between 40% and 46%. One caution: if a leaver’s AUM is what was left after withdrawals, low AUM is partly caused by leaving.', f:'Fields: AUM, Attrit? and every category field.' },
      { q:'Heatmap of leave rate by segment and engagement level', a: () => { const h = leaveHeat(); const fl = [].concat.apply([], h.values); return 'Leave rates range from ' + Math.min.apply(null, fl) + '% to ' + Math.max.apply(null, fl) + '% across these groups, so engagement barely separates clients who leave from those who stay. AUM is the far stronger signal.'; }, c: () => Object.assign({ type:'heatmap', title:'Leave rate by segment and engagement', unit:'%' }, leaveHeat()), f:'Fields: Market Segment, Engagement, Attrit?' },
      { q:'Chart AUM at risk by segment and risk tier', a: () => { const k = riskStack(), tot = k.series.map(s => s.values.reduce((x, y) => x + y, 0)); return 'Most AUM at risk sits with Low chance clients, because they hold far more AUM: ' + k.series.map((s, i) => s.name + ' $' + (Math.round(tot[i] * 10) / 10) + 'M').join(', ') + '. ' + k.labels[0] + ' has the most AUM at risk overall, $' + (Math.round(k.series.reduce((x, sr) => x + sr.values[0], 0) * 10) / 10) + 'M.'; }, c: () => Object.assign({ type:'stacked', title:'AUM at risk by segment and risk tier, 120-day window', unit:'$M' }, riskStack()), f:'Fields: Market Segment, AUM, Join Date' },
    ];
    const ask = i => () => { const a = answers[i]; this.setState({ chat:true, msgs: st.msgs.concat([{ me:true, text:a.q }, { me:false, text:a.a(), chart: a.c ? a.c() : null, fields:a.f }]) }); setTimeout(() => { const el = document.querySelector('aside[aria-label="Ask the data"] [aria-live]'); if (el) el.scrollTop = el.scrollHeight; }, 30); };
    const route = s => { s = s.toLowerCase(); if (/call|who|contact|priorit/.test(s)) return 0; if (/offer|review|fee/.test(s)) return 1; if (/segment|hnw|millennial|affluent/.test(s)) return 2; if (/window|risk|how much|first/.test(s)) return 3; if (/engag|nps|predict|why|driver|cause|aum/.test(s)) return 4; return -1; };
    const toEnd = () => setTimeout(() => { const el = document.querySelector('aside[aria-label="Ask the data"] [aria-live]'); if (el) el.scrollTop = el.scrollHeight; }, 30);
    const cfmt = (v, u) => u === '%' ? v + '%' : u === '$M' ? '$' + v + 'M' : u === '$K' ? '$' + v + 'K' : Number(v).toLocaleString('en-US');
    const SER = dark ? ['#5B8BC4', '#1FA77E', '#9277E8', '#D2649E'] : ['#2F6FBF', '#00A385', '#7B5BD6', '#C9539A'];
    const chartView = c => {
      const W = 318, none = { isBar:false, isSvg:false, rows:[], crect:[], cpath:[], cdot:[], ctext:[], leg:[], hasLeg:false, cnote:'', hasNote:false, vh:150, ctitle:'', caria:'', bw:'auto' };
      if (!c || typeof c !== 'object') return none;
      const u = c.unit, f = v => cfmt(v, u), r1 = v => Math.round(v * 10) / 10;
      const cut = (l, px, sz) => { const n = Math.max(3, Math.floor(px / ((sz || 11) * 0.53))); return l.length > n ? l.slice(0, n - 1) + '…' : l; };
      const R = [], P = [], D = [], X = [];
      const tx = (x, y, str, o) => X.push(Object.assign({ x: r1(x), y: r1(y), tip: '', sz: 11, wt: 400, f: t.muted, a: 'start' }, o || {}, { t: str }));
      const rc = (x, y, w, h, fill, tip, o) => R.push({ x: r1(x), y: r1(y), w: r1(Math.max(w, 0)), h: r1(Math.max(h, 0)), f: fill, o: o == null ? 1 : o, tip });
      const done = (o) => Object.assign(none, { isSvg:true, bw:'92%', crect:R, cpath:P, cdot:D, ctext:X, ctitle:c.title }, o);
      const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const short = l => { const m = /^(\d{4})-(\d{2})$/.exec(l); return m ? MON[+m[2] - 1] + ' ' + m[1] : l.replace(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?/, '$1'); };
      const RISK = { high: t.red, medium: t.medBar, low: t.peak };
      const sc = (S) => { const k = S.map(s => s.name.toLowerCase().replace(/\s*(risk|tier)$/, '').trim()); return k.every(x => RISK[x]) ? k.map(x => RISK[x]) : S.map((s, i) => SER[i]); };
      const legOf = series => { const cs = sc(series); return series.map((s, i) => ({ n: s.name, c: cs[i] })); };
      if (c.type === 'bar' && Array.isArray(c.values)) {
        const max = Math.max.apply(null, c.values) || 1;
        return Object.assign(none, { isBar:true, bw:'92%', ctitle:c.title, caria: c.title + ': ' + c.labels.map((l, i) => l + ' ' + f(c.values[i])).join(', '), rows: c.labels.map((l, i) => ({ label:l, val:f(c.values[i]), w: Math.max(1, c.values[i] / max * 100).toFixed(1) + '%' })) });
      }
      if (c.type === 'line') {
        const S = c.series, n = c.labels.length, multi = S.length > 1, H = 150, top = 22, base = 116;
        const max = Math.max.apply(null, [].concat.apply([], S.map(s => s.values))) || 1;
        const xs = i => 10 + (n === 1 ? 149 : i * 298 / (n - 1)), ys = v => base - v / max * (base - top);
        const anc = i => i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', ax = i => i === 0 ? 4 : i === n - 1 ? W - 4 : xs(i);
        P.push({ d: 'M4 ' + base + ' L' + (W - 4) + ' ' + base, f: 'none', s: t.line, sw: 1, da: '', tip: '' });
        S.forEach((s, k) => {
          const col = multi ? sc(S)[k] : t.blue, pts = s.values.map((v, i) => ({ x: r1(xs(i)), y: r1(ys(v)) }));
          P.push({ d: 'M' + pts.map(p => p.x + ' ' + p.y).join(' L'), f: 'none', s: col, sw: 2, da: '', tip: s.name });
          pts.forEach((p, i) => D.push({ x: p.x, y: p.y, r: 3, f: col, tip: (multi ? s.name + ', ' : '') + c.labels[i] + ': ' + f(s.values[i]) }));
        });
        if (!multi) {
          const v = S[0].values, hi = v.indexOf(Math.max.apply(null, v)), show = n <= 6 ? v.map((x, i) => i) : [0, hi, n - 1].filter((x, i, a) => a.indexOf(x) === i);
          show.forEach(i => tx(ax(i), ys(v[i]) - 8, f(v[i]), { f: t.text, a: anc(i) }));
        } else {
          const ends = S.map((s, k) => ({ k, y: ys(s.values[n - 1]) - 8 })).sort((a, b) => a.y - b.y);
          for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 12) ends[i].y = ends[i - 1].y + 12;
          ends.forEach(e => tx(W - 4, Math.max(10, e.y), f(S[e.k].values[n - 1]), { f: t.text, a: 'end' }));
        }
        let xl = c.labels.map(short); const yr = xl.map(l => (/ (\d{4})$/.exec(l) || [])[1]);
        const oneYr = yr[0] && yr.every(y => y === yr[0]); if (oneYr) xl = xl.map(l => l.replace(/ \d{4}$/, ''));
        const fits = n > 1 && Math.max.apply(null, xl.map(l => l.length)) * 6.6 <= 298 / (n - 1) - 6;
        (fits ? xl.map((l, i) => i) : [0, n - 1]).forEach(i => tx(ax(i), 134, xl[i], { a: anc(i) }));
        return done({ vh: H, ctitle: oneYr && c.title.indexOf(yr[0]) < 0 ? c.title + ', ' + yr[0] : c.title, leg: multi ? legOf(S) : [], hasLeg: multi,
          caria: c.title + ': ' + S.map(s => s.name + ' ' + c.labels.map((l, i) => l + ' ' + f(s.values[i])).join(', ')).join('; ') });
      }
      if (c.type === 'stacked' || c.type === 'grouped') {
        const S = c.series, L = c.labels, k = S.length, CS = sc(S), LW = 108, BX = LW + 6, VW = 52, BW = W - BX - VW;
        const tot = L.map((l, i) => S.reduce((a, s) => a + s.values[i], 0));
        const max = (c.type === 'stacked' ? Math.max.apply(null, tot) : Math.max.apply(null, [].concat.apply([], S.map(s => s.values)))) || 1;
        let y = 2;
        L.forEach((l, i) => {
          if (c.type === 'stacked') {
            tx(0, y + 11, cut(l, LW), { f: t.text, tip: l });
            let x = BX; S.forEach((s, j) => { const w = s.values[i] / max * BW; if (w > 0) { rc(x, y, Math.max(w - 2, 1), 14, CS[j], l + ', ' + s.name + ': ' + f(s.values[i])); x += w; } });
            tx(W, y + 11, f(r1(tot[i])), { f: t.text, a: 'end' }); y += 22;
          } else {
            const h = k * 10 + (k - 1) * 2;
            tx(0, y + h / 2 + 4, cut(l, LW), { f: t.text, tip: l });
            S.forEach((s, j) => { const w = s.values[i] / max * BW, yy = y + j * 12; rc(BX, yy, Math.max(w, 1), 10, CS[j], l + ', ' + s.name + ': ' + f(s.values[i])); tx(BX + Math.max(w, 1) + 4, yy + 9, f(s.values[i]), { sz: 10, f: t.text }); });
            y += h + 10;
          }
        });
        const note = c.type === 'stacked' ? 'Number at the end of each bar is the total.' : '';
        return done({ vh: Math.ceil(y), leg: legOf(S), hasLeg: true, cnote: note, hasNote: !!note,
          caria: c.title + ': ' + L.map((l, i) => l + ' ' + S.map(s => s.name + ' ' + f(s.values[i])).join(', ')).join('; ') });
      }
      if (c.type === 'donut') {
        const v = c.values, sum = v.reduce((a, b) => a + b, 0) || 1, cx = 70, cy = 72, ro = 62, ri = 38, col = i => i < 4 ? SER[i] : t.peak;
        let a0 = -Math.PI / 2;
        v.forEach((x, i) => {
          const a1 = a0 + x / sum * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, pt = (r, a) => r1(cx + r * Math.cos(a)) + ' ' + r1(cy + r * Math.sin(a));
          const d = v.length === 1 ? '' : 'M' + pt(ro, a0) + ' A' + ro + ' ' + ro + ' 0 ' + big + ' 1 ' + pt(ro, a1) + ' L' + pt(ri, a1) + ' A' + ri + ' ' + ri + ' 0 ' + big + ' 0 ' + pt(ri, a0) + ' Z';
          P.push({ d, f: col(i), s: t.panel2, sw: 2, da: '', tip: c.labels[i] + ': ' + f(x) });
          a0 = a1;
        });
        const share = u !== '%', rowH = Math.min(26, 144 / v.length), y0 = 72 - rowH * v.length / 2;
        v.forEach((x, i) => {
          const y = y0 + i * rowH; rc(152, y + 2, 10, 10, col(i), c.labels[i]);
          tx(168, y + 11, cut(c.labels[i], 150), { f: t.text, tip: c.labels[i] });
          tx(168, y + 23, f(x) + (share ? ', ' + Math.round(x / sum * 100) + '%' : ''), { sz: 10 });
        });
        return done({ vh: 146, cnote: share ? 'Percent is each slice\'s share of the total shown.' : '', hasNote: share,
          caria: c.title + ': ' + c.labels.map((l, i) => l + ' ' + f(v[i])).join(', ') });
      }
      if (c.type === 'scatter') {
        const pts = c.points, fx = v => cfmt(v, c.xunit), fy = v => cfmt(v, c.yunit), H = 206, L0 = 44, T0 = 22, B0 = 176, R0 = W - 6;
        const xm = Math.max.apply(null, pts.map(p => p.x)) * 1.05 || 1, ym = Math.max.apply(null, pts.map(p => p.y)) * 1.08 || 1;
        const sx = v => L0 + v / xm * (R0 - L0), sy = v => B0 - v / ym * (B0 - T0), nice = v => v >= 100 ? Math.round(v) : r1(v);
        P.push({ d: 'M' + L0 + ' ' + T0 + ' L' + L0 + ' ' + B0 + ' L' + R0 + ' ' + B0, f: 'none', s: t.line, sw: 1, da: '', tip: '' });
        [0.5, 1].forEach(q => P.push({ d: 'M' + L0 + ' ' + r1(sy(ym * q / 1.08)) + ' L' + R0 + ' ' + r1(sy(ym * q / 1.08)), f: 'none', s: t.line, sw: 1, da: '2 3', tip: '' }));
        [0, 0.5, 1].forEach(q => { const yv = nice(ym * q / 1.08); tx(L0 - 4, sy(ym * q / 1.08) + 4, fy(yv), { a: 'end', sz: 10 }); });
        [0, 0.5, 1].forEach(q => { const xv = nice(xm * q / 1.05); tx(sx(xm * q / 1.05), B0 + 14, fx(xv), { a: q === 0 ? 'start' : q === 1 ? 'end' : 'middle', sz: 10 }); });
        tx(0, 10, c.ytitle, { sz: 10 }); tx(R0, H - 2, c.xtitle, { a: 'end', sz: 10 });
        pts.forEach(p => D.push({ x: r1(sx(p.x)), y: r1(sy(p.y)), r: 4, f: t.blue, tip: p.label + ': ' + c.xtitle + ' ' + fx(p.x) + ', ' + c.ytitle + ' ' + fy(p.y) }));
        const placed = pts.map(p => [sx(p.x) - 4, sy(p.y) - 4, sx(p.x) + 4, sy(p.y) + 4]);
        const hit = b => placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
        pts.map((p, i) => i).sort((a, b) => pts[b].y - pts[a].y).slice(0, 3).forEach(i => { const p = pts[i], x = sx(p.x), right = x > W * 0.62, lab = cut(p.label, 110, 10), w = lab.length * 5.7;
          let y = sy(p.y) + 4, bx = () => right ? [x - 7 - w, y - 9, x - 7, y + 2] : [x + 7, y - 9, x + 7 + w, y + 2];
          for (const dy of [0, 13, -13, 26, -26]) { y = sy(p.y) + 4 + dy; if (y > T0 && y < B0 - 2 && !hit(bx())) break; }
          placed.push(bx()); tx(right ? x - 7 : x + 7, y, lab, { a: right ? 'end' : 'start', f: t.text, sz: 10, tip: p.label }); });
        return done({ vh: H, cnote: 'Names shown for the three highest. Hover a dot for the client.', hasNote: pts.length > 3,
          caria: c.title + ': ' + pts.map(p => p.label + ' ' + fx(p.x) + ' and ' + fy(p.y)).join('; ') });
      }
      if (c.type === 'heatmap') {
        const rows = c.rows, cols = c.cols, V = c.values, flat = [].concat.apply([], V), lo = Math.min.apply(null, flat), hi = Math.max.apply(null, flat);
        const LW = 100, cw = (W - LW) / cols.length, ch = 24, top = 18, dp = flat.some(v => !Number.isInteger(v)) ? 1 : 0, hf = v => cfmt(v.toFixed(dp), u);
        cols.forEach((l, j) => tx(LW + cw * j + cw / 2, 11, cut(l, cw - 4, 10), { a: 'middle', sz: 10, tip: l }));
        rows.forEach((l, i) => {
          tx(0, top + i * ch + 16, cut(l, LW - 6, 11), { f: t.text, tip: l });
          cols.forEach((cl, j) => { const v = V[i][j], q = hi > lo ? (v - lo) / (hi - lo) : 0.5, o = r1(0.12 + q * 0.88);
            rc(LW + cw * j + 1, top + i * ch + 1, cw - 2, ch - 2, t.blue, l + ', ' + cl + ': ' + hf(v), o);
            tx(LW + cw * j + cw / 2, top + i * ch + 16, hf(v), { a: 'middle', sz: 10, f: o > 0.55 ? '#FFFFFF' : t.text, wt: 600, tip: l + ', ' + cl + ': ' + f(v) }); });
        });
        return done({ vh: top + rows.length * ch + 2, cnote: 'Darker cells are higher. Lowest ' + f(lo) + ', highest ' + f(hi) + '.', hasNote: true,
          caria: c.title + ': ' + rows.map((l, i) => l + ': ' + cols.map((cl, j) => cl + ' ' + f(V[i][j])).join(', ')).join('; ') });
      }
      if (c.type === 'waterfall') {
        const v = c.values, n = v.length + 1, H = 176, top = 20, base = 146, labs = c.labels.concat([c.total || 'Net change']);
        let run = 0; const steps = v.map(x => { const a = run; run += x; return [a, run]; }); const net = run;
        const all = [0].concat.apply([0], steps).concat([net]), mx = Math.max.apply(null, all), mn = Math.min.apply(null, all), span = (mx - mn) || 1;
        const sy = x => top + (mx - x) / span * (base - top), slot = (W - 4) / n, bw = Math.min(52, slot * 0.62);
        const sign = x => (x < 0 ? '−' : '+') + f(r1(Math.abs(x)));
        P.push({ d: 'M2 ' + r1(sy(0)) + ' L' + (W - 2) + ' ' + r1(sy(0)), f: 'none', s: t.line, sw: 1, da: '', tip: '' });
        steps.concat([[0, net]]).forEach((s, i) => {
          const isNet = i === n - 1, x = 2 + slot * i + (slot - bw) / 2, y1 = sy(Math.max(s[0], s[1])), y2 = sy(Math.min(s[0], s[1])), d = s[1] - s[0];
          const fill = isNet ? t.blue : d >= 0 ? t.green : t.red, lab = isNet ? (net < 0 ? '−' : '') + f(r1(Math.abs(net))) : sign(d);
          rc(x, y1, bw, Math.max(y2 - y1, 1), fill, labs[i] + ': ' + lab);
          tx(x + bw / 2, (d >= 0 || isNet && net >= 0) ? y1 - 5 : y2 + 12, lab, { a: 'middle', f: t.text, sz: 10, wt: 600 });
          tx(x + bw / 2, H - 14, cut(labs[i], slot - 4), { a: 'middle', sz: 10, tip: labs[i] });
          if (!isNet) P.push({ d: 'M' + r1(x + bw) + ' ' + r1(sy(s[1])) + ' L' + r1(x + slot) + ' ' + r1(sy(s[1])), f: 'none', s: t.muted, sw: 1, da: '2 2', tip: '' });
        });
        return done({ vh: H - 6, leg: [{ n: 'Adds', c: t.green }, { n: 'Subtracts', c: t.red }, { n: c.total || 'Net change', c: t.blue }], hasLeg: true,
          caria: c.title + ': ' + c.labels.map((l, i) => l + ' ' + sign(v[i])).join(', ') + ', ' + (c.total || 'net change') + ' ' + f(r1(net)) });
      }
      return none;
    };
    const live = !!(this.apiBase && st.askOn);
    const local = txt => { const i = route(txt); return i < 0 ? null : { me:false, text:answers[i].a(), fields:answers[i].f }; };
    const send = () => { const txt = st.draft.trim(); if (!txt || st.asking) return;
      if (!live) { const r = local(txt) || { me:false, text:'This preview only answers the suggested questions. On the published app, Claude answers any question about this data and names the fields it used.' }; this.setState({ draft:'', msgs: st.msgs.concat([{ me:true, text:txt }, r]) }); toEnd(); return; }
      const base = st.msgs.concat([{ me:true, text:txt }]);
      this.setState({ draft:'', asking:true, msgs: base.concat([{ me:false, text:'Claude is querying the client records…', pending:true }]) }); toEnd();
      this.api('POST', '/ask', { vid:this.vid(), q:txt, today:(d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))(new Date()) })
        .then(j => { this.setState({ asking:false, askLeft:j.left, msgs: base.concat([{ me:false, text:j.answer, chart:j.chart || null, fields:(j.fields ? j.fields + '. ' : '') + 'Answered by Claude.' }]) }); toEnd(); })
        .catch(e => { this.setState({ asking:false, msgs: base.concat([{ me:false, text: e.message }]) }); toEnd(); }); };
    const msgs = st.msgs.map(m => Object.assign({ text:m.text, fields:m.fields || '', fieldsShow: m.fields ? 'block' : 'none', align: m.me ? 'flex-end' : 'flex-start', bg: m.me ? t.blue : t.panel2, fg: m.me ? '#fff' : (m.pending ? t.muted : t.text) }, chartView(m.chart)));
    const askNote = live ? 'Use plain English to ask Claude about the clients in this app. If the records don’t have the answer, it will tell you. Suggested questions get instant answers, and you can ask up to 25 questions a day.' + (st.askLeft == null ? '' : ' ' + st.askLeft + ' left today.') : 'Preview. Suggested questions are worked out from the data on this page. On the published app, Claude also answers typed questions.';

    return Object.assign(base, {
      loading:false, isQueue: st.screen === 'queue', isClient: st.screen === 'client', isOffers: st.screen === 'offers', isLost: st.screen === 'lost', isOverview: st.screen === 'overview', isHelp: onHelp, isModel: st.screen === 'model',
      views, q: st.q, onSearch: e => this.setState({ q: e.target.value }), showResults: q.length >= 2, results, resultNote,
      segOpts, typeOpts, bandOpts, sortOpts,
      onSeg: e => this.setState({ seg: e.target.value, page:0, view:null, minProb:0 }), onType: e => this.setState({ type: e.target.value, page:0, view:null, minProb:0 }), onBand: e => this.setState({ band: +e.target.value, page:0, view:null, minProb:0 }), riskValue, exposureLine, highLabel, openHigh, peakTxt: t.muted, onSort: e => this.setState({ sort: e.target.value, page:0 }),
      heroValue, heroDelta, heroNote, heroLine, heroArea, heroPts, heroGrid, heroTicks, band, ranges, tiles,
      queue, queueNote, filtShow: filt.length ? 'inline-block' : 'none', clearFilters: () => this.setState({ seg:'All segments', type:'All client types', band:-1, minAum:0, minProb:0, view:null, page:0 }), pageNote: list.length ? 'Showing ' + (page * per + 1) + '–' + Math.min(list.length, page * per + per) + ' of ' + list.length.toLocaleString() : 'No clients match these filters',
      prevPage: () => this.setState({ page: Math.max(0, page - 1) }), nextPage: () => this.setState({ page: Math.min(pages - 1, page + 1) }),
      d, curveLine, curveArea, openFull: openFullFor(cur.id),
      queueEmpty: list.length === 0, emptyTitle: st.statusF === 'mine' ? 'No clients are assigned to you yet' : 'No clients match these filters', emptyBody: st.statusF === 'mine' ? 'Tick clients in the All tab and select “Assign to me”, or take the top 10.' : 'Try another status tab or clear the segment, client type and days filters.', assignShow: st.statusF === 'mine' ? 'inline-block' : 'none', assignTop: () => this.act({ kind:'assign', ids: listAll.slice(0, 10).map(c => c.id) }), showAll: () => this.setState({ statusF:'all', page:0 }),
      ov, bt, defs, notes, statusTabs, qMinH: 40 + st.per * 57.8, asOfL, nRowsL, lost20L: lost20.toLocaleString(), lostAmtL: lostAmt.length.toLocaleString(), lostRange: monL(M.d.meta.attrMin) + ' to ' + asOfL, legend: [[0.8,'75%+'],[0.6,'50–74%'],[0.2,'Under 50%']].map(([p,range]) => Object.assign({ range }, tierOf(p))), legBar: t.blue, hs, caveat, goModel: go('model'), scheme: dark ? 'dark' : 'light',
      exportCsv: () => download(list, 'retention-queue.csv'), exportPicked: () => download(list.filter(c => st.picked[c.id]).concat(pickedIds.filter(id => !list.find(c => c.id === id)).map(id => M.byId[id]).filter(Boolean)), 'retention-selected.csv'),
      bulkOn: pickedIds.length > 0, bulkLabel: pickedIds.length + ' selected', clearPicked: () => this.setState({ picked:{} }),
      bulkMine: () => { if (pickedIds.length) this.act({ kind:'assign', ids:pickedIds.slice(0, 60) }); }, bulkContacted: () => { if (pickedIds.length) this.act({ kind:'contacted', ids:pickedIds.slice(0, 60) }); }, bulkUncontacted: () => { if (pickedIds.length) this.act({ kind:'uncontacted', ids:pickedIds.slice(0, 60) }); },
      allPicked: queue.length > 0 && list.slice(page * per, page * per + per).every(c => st.picked[c.id]), pickAll: e => { const on = e.target.checked; const pk = Object.assign({}, st.picked); list.slice(page * per, page * per + per).forEach(c => { pk[c.id] = on; }); this.setState({ picked: pk }); },
      perOpts: [12, 25, 50].map(v => ({ v, sel: v === st.per })), onPer: e => this.setState({ per: +e.target.value, page:0 }),
      outcomeOpts, fErr: st.fErr, fErrShow: st.fErr ? 'block' : 'none', fMineOn: st.fMine || st.role === 'advisor', onMine: e => this.setState({ fMine: e.target.checked }), onOutcome: e => this.setState({ fOutcome: e.target.value, fErr:'' }), fNext: st.fNext, onNext: e => this.setState({ fNext: e.target.value, fErr:'' }), fNote: st.fNote, onNoteSel: e => this.setState({ fNote: e.target.value }), noteOpts: [{ v:'', label:'No note' }].concat(['Asked for a review','Fee concern','Moving assets','No concerns raised'].map(v => ({ v, label:v }))).map(o => Object.assign(o, { sel: o.v === st.fNote })),
      syncText: st.sync ? st.sync : (st.apiOk ? 'Saved for 7 days. Only you see your calls.' + (st.calls7d != null ? ' The team logged ' + st.calls7d.toLocaleString() + (st.calls7d === 1 ? ' call' : ' calls') + ' this week.' : '') : (!this.apiBase ? 'Preview: calls are saved in this browser only.' : st.apiDown ? 'The save server can’t be reached right now, so calls are saved in this browser only.' : 'Connecting to the save server…')), syncFg: st.syncErr ? t.redText : t.muted, saveCall,
      n: st.n, setN: e => this.setState({ n: +e.target.value }), covPct, covW, covLeavers, winCount, covAmt, totLeavers, covLine, covArea, covX, covY, covGrid,
      hist, histLine, histText, histTitle, peakStats, touch, dumb,
      soon, soonTitle, cl, curve, backToQueue: go('queue'), logReview,
      offerTiles, offerGrid, lostKpis, lostBars, lostGrid, daysBars, daysTitle, daysSub, daysNote, lostRows,
      lostPageNote: 'Showing ' + (lp * lper + 1) + '–' + Math.min(lostAll.length, lp * lper + lper) + ' of ' + lostAll.length.toLocaleString(),
      lostPrev: () => this.setState({ lostPage: Math.max(0, lp - 1) }), lostNext: () => this.setState({ lostPage: Math.min(lpages - 1, lp + 1) }),
      msgs, suggest: answers.map((a, i) => ({ q:a.q, ask: ask(i) })), draft: st.draft, onDraft: e => this.setState({ draft: e.target.value }), onDraftKey: e => { if (e.key === 'Enter') send(); }, send, askNote, askH: (() => { try { return window.self === window.top && window.innerHeight <= screen.availHeight + 2 && document.documentElement.scrollHeight <= window.innerHeight + 2; } catch (e) { return false; } })() ? '100%' : 'min(100%, 720px)', noMsgs: !st.msgs.length, hasMsgs: st.msgs.length > 0, askBusy: st.asking ? 'true' : 'false', askLabel: st.asking ? 'Asking…' : 'Ask'
    });
  }
}

window.addEventListener('DOMContentLoaded', function () { RD.mount(Component, window.RD_TEMPLATE, document.getElementById('app'), {}); });
