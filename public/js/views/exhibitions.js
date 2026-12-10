// 전시회 (외부 행사 참가 이력 + 검토) 뷰
// 업무 현황과 같은 구성: 필터 바 -> 목록 표 -> 상세 팝오버(탭) -> 슬라이드 패널 폼
const ExhibitionsView = {
  items: [],
  editor: false,
  lines: [],
  mode: 'history',        // 'history' 참가 이력 | 'review' 검토
  filterYears: [],
  filterKinds: [],
  filterProducts: [],
  query: '',

  KINDS: ['전시회', '세미나/컨퍼런스', '포럼', '기업행사', '기술교류회/상담회', '자체행사', '기타'],
  FORMS: ['단독 부스', '공동관', '파트너 부스 지원', '발표', '패널', '초청 시연', '자체 주최', '참석'],
  DECISIONS: ['검토중', '참가', '불참', '보류', '참관', '취소'],
  NO_BOOTH_FORMS: ['발표', '패널', '참석'],
  PARTNER_FORMS: ['공동관', '파트너 부스 지원'],
  // 진행 기록 제목 추천 (2025년 전시회 점검 목록 단계명)
  LOG_STEPS: ['참가 검토', '부스 신청', '부스 기안', '부대시설 신청', '부대시설 기안', '부스 배정', '디렉토리 등 서류 제출',
    '출입증 신청', '부대행사 신청', '부스 디자인 컨펌', '전시 콘텐츠 구성', '백월 문구 확정', '부스 인력 확정',
    '현장 운영', '리드 수집', 'DB 수취 및 Relate 입력', 'EDM 발송', '결과 보고서'],

  async render() {
    const content = document.getElementById('content');
    content.innerHTML = `
      <div class="loading-state">
        <div class="loading-spinner"></div>
        <span>행사 목록을 불러오고 있습니다</span>
      </div>
    `;
    await this.load();

    const actions = document.getElementById('topbar-actions');
    actions.innerHTML = this.editor ? '<button class="vn-btn vn-btn--primary" id="btn-add-exh"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-plus"/></svg>행사 추가</button>' : '';
    document.getElementById('btn-add-exh')?.addEventListener('click', () => this.openForm());

    if (!this.editor) this.mode = 'history';
    this.renderList(content);
  },

  async load() {
    try {
      const res = await API.get('/exhibitions');
      this.items = res.data || [];
      this.editor = !!res.meta?.editor;
    } catch (e) {
      this.items = [];
      App.toast(e.message || '행사 목록을 불러오지 못했습니다.', 'error');
    }
  },

  // ───────── 표시용 헬퍼 ─────────
  _d(v) { return v ? String(v).slice(0, 10) : ''; },

  dateLabel(e, withYear = false) {
    const s = this._d(e.start_date);
    const en = this._d(e.end_date);
    if (!s) return e.date_text || '';
    const fmt = (d) => withYear ? d : d.slice(5).replace('-', '.');
    return en && en !== s ? `${fmt(s)} ~ ${fmt(en)}` : fmt(s);
  },

  productNames(e) {
    return (e.products || []).map(id => App.getProductName(id)).filter(Boolean).join(', ');
  },

  num(v) { return v === null || v === undefined ? '-' : Number(v).toLocaleString('ko-KR'); },

  isEnded(e) {
    const end = this._d(e.end_date) || this._d(e.start_date);
    return !!end && end < new Date().toISOString().slice(0, 10);
  },

  needsResult(e) {
    return this.editor && e.decision === '참가' && this.isEnded(e)
      && e.db_count == null && e.consult_count == null && e.booth_visitors == null;
  },

  decisionBadge(d) {
    const cls = { '참가': 'badge-done', '검토중': 'badge-plan', '보류': 'badge-plan', '참관': 'badge-skip', '불참': 'badge-skip', '취소': 'badge-warn' }[d] || 'badge-skip';
    return `<span class="badge ${cls}">${escHtml(d)}</span>`;
  },

  fileUrl(id, inline) { return `api/exhibitions/files/${id}${inline ? '?inline=1' : ''}`; },
  isImage(f) { return /^image\//.test(f.mimetype || ''); },
  isPdf(f) { return f.mimetype === 'application/pdf'; },

  // ───────── 필터 ─────────
  getFiltered() {
    const q = this.query.trim().toLowerCase();
    return this.items.filter(e => {
      if (this.mode === 'history' && e.decision !== '참가') return false;
      if (this.filterYears.length && !this.filterYears.includes(String(e.year))) return false;
      if (this.filterKinds.length && !this.filterKinds.includes(e.event_kind)) return false;
      if (this.filterProducts.length && !(e.products || []).some(p => this.filterProducts.includes(String(p)))) return false;
      if (q) {
        const hay = [e.name, e.venue, e.organizer, e.backwall_main, e.backwall_sub, e.demo_text, e.partner_name, this.productNames(e)]
          .filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  groupByYear(list) {
    const groups = new Map();
    list.forEach(e => {
      if (!groups.has(e.year)) groups.set(e.year, []);
      groups.get(e.year).push(e);
    });
    return [...groups.entries()].sort((a, b) => b[0] - a[0]);
  },

  // ───────── 목록 ─────────
  renderList(content) {
    const filtered = this.getFiltered();
    const years = [...new Set(this.items.map(e => String(e.year)))].sort((a, b) => b - a);
    const hasFilters = this.filterYears.length || this.filterKinds.length || this.filterProducts.length;

    const chip = (attr, value, label, checked) => `
      <label style="display:flex;align-items:center;gap:5px;font-size:var(--vn-text-body-sm-size);cursor:pointer;padding:3px 8px;border-radius:6px;border:0.5px solid var(--color-border);background:${checked ? 'var(--color-primary-bg)' : 'var(--color-bg-secondary)'};color:var(--color-text-primary);">
        <input type="checkbox" ${attr}="${escHtml(value)}" ${checked ? 'checked' : ''} style="width:auto;height:auto;margin:0;accent-color:var(--color-primary);">
        ${escHtml(label)}
      </label>`;
    const groupLabel = (t) => `<div style="font-size:var(--vn-text-caption-size);font-weight:700;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:0.3px;margin-bottom:8px;">${t}</div>`;

    const dropdownHtml = `
      <div class="filter-dropdown" id="exh-filter-dropdown" style="display:none;position:absolute;top:calc(100% + 6px);left:0;z-index:80;background:var(--color-bg-primary);border-radius:10px;padding:16px;min-width:340px;max-width:440px;box-shadow:var(--shadow-lg);border:0.5px solid var(--color-border);">
        ${groupLabel('연도')}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
          ${years.map(y => chip('data-f-year', y, y, this.filterYears.includes(y))).join('') || '<span style="font-size:var(--vn-text-body-sm-size);color:var(--color-text-hint);">없음</span>'}
        </div>
        ${groupLabel('유형')}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
          ${this.KINDS.map(k => chip('data-f-kind', k, k, this.filterKinds.includes(k))).join('')}
        </div>
        ${groupLabel('출품 제품')}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
          ${App.products.map(p => chip('data-f-product', p.id, p.name, this.filterProducts.includes(String(p.id)))).join('')}
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:8px;border-top:1px solid var(--color-border);">
          <button class="vn-btn vn-btn--sm" id="exh-filter-reset">초기화</button>
          <button class="vn-btn vn-btn--primary vn-btn--sm" id="exh-filter-apply">적용</button>
        </div>
      </div>
    `;

    const activeTags = [
      ...this.filterYears.map(y => `<span class="filter-tag" data-rm-year="${escHtml(y)}">${escHtml(y)}<svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></span>`),
      ...this.filterKinds.map(k => `<span class="filter-tag" data-rm-kind="${escHtml(k)}">${escHtml(k)}<svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></span>`),
      ...this.filterProducts.map(id => `<span class="filter-tag" data-rm-product="${escHtml(id)}">${escHtml(App.getProductName(id))}<svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></span>`),
    ].join('');

    const modeToggle = this.editor ? `
      <div class="view-toggle-group">
        <button class="view-toggle-btn ${this.mode === 'history' ? 'active' : ''}" data-mode="history" title="참가한 행사">참가 이력</button>
        <button class="view-toggle-btn ${this.mode === 'review' ? 'active' : ''}" data-mode="review" title="검토한 행사 전체와 결정">검토</button>
      </div>
    ` : '';

    const filterHtml = `
      <div class="filter-bar" style="position:relative;">
        ${modeToggle}
        <button class="filter-btn ${!hasFilters && !this.query ? 'active' : ''}" id="exh-filter-all">전체</button>
        <div style="position:relative;">
          <button class="filter-btn ${hasFilters ? 'active' : ''}" id="exh-filter-toggle">필터<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-chevron-down"/></svg></button>
          ${dropdownHtml}
        </div>
        <input type="search" id="exh-search" class="exh-search" value="${escHtml(this.query)}" placeholder="행사명, 장소, 백월 문구, 제품 검색">
        ${activeTags}
        ${this.mode === 'history' ? `
          <span style="flex:1;"></span>
          <button class="filter-btn" id="exh-export-csv" title="지금 보이는 목록을 엑셀(CSV)로 내려받기">엑셀 다운로드</button>
          <button class="filter-btn" id="exh-export-copy" title="지금 보이는 목록을 표로 복사 (제안서, 엑셀에 붙여넣기)">표 복사</button>
        ` : ''}
      </div>
    `;

    const body = this.mode === 'review' ? this.reviewTable(filtered) : this.historyTable(filtered);
    content.innerHTML = filterHtml + body;
    this._bindListEvents(content);
  },

  historyTable(list) {
    const groups = this.groupByYear(list);
    const rows = groups.map(([year, items]) => `
      <tr class="exh-year-row"><td colspan="7">${year}<span>${items.length}건</span></td></tr>
      ${items.map(e => `
        <tr class="list-row" data-id="${e.id}">
          <td style="width:64px;">${e.cover_id
            ? `<img class="exh-thumb" src="${this.fileUrl(e.cover_id, true)}" alt="" loading="lazy">`
            : '<div class="exh-thumb exh-thumb-empty"></div>'}</td>
          <td style="white-space:nowrap;">${escHtml(this.dateLabel(e)) || '<span style="color:var(--color-text-hint)">-</span>'}</td>
          <td class="list-cell-title">
            <span class="list-cell-display">${escHtml(e.name)}</span>
            ${this.needsResult(e) ? '<span class="badge badge-warn" style="margin-left:6px;">결과 미작성</span>' : ''}
            ${e.venue ? `<div class="exh-sub">${escHtml(e.venue)}</div>` : ''}
          </td>
          <td>${escHtml(e.event_kind || '')}</td>
          <td>${escHtml(e.participation_form || '')}${e.partner_name ? `<div class="exh-sub">${escHtml(e.partner_name)}</div>` : ''}</td>
          <td>${escHtml(this.productNames(e)) || '<span style="color:var(--color-text-hint)">-</span>'}</td>
          <td class="exh-num">${this.num(e.db_count)}</td>
        </tr>
      `).join('')}
    `).join('');

    return `
      <div class="list-view-wrap">
        <table class="list-view-table exh-table">
          <thead>
            <tr><th></th><th>일자</th><th>행사명</th><th>유형</th><th>참가 형태</th><th>출품 제품</th><th class="exh-num">DB</th></tr>
          </thead>
          <tbody>
            ${rows || `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--color-text-muted);">${this.items.length ? '조건에 맞는 행사가 없습니다' : '등록된 참가 행사가 없습니다'}</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  },

  reviewTable(list) {
    // 같은 행사의 직전 연도 결정을 한 단어로 보여 준다
    const lastYear = (e) => {
      if (!e.line_id) return '-';
      const prev = this.items.find(x => x.line_id === e.line_id && x.year === e.year - 1);
      return prev ? prev.decision : '-';
    };
    const groups = this.groupByYear(list);
    const rows = groups.map(([year, items]) => `
      <tr class="exh-year-row"><td colspan="7">${year}<span>${items.length}건</span></td></tr>
      ${items.map(e => `
        <tr class="list-row" data-id="${e.id}">
          <td style="white-space:nowrap;">${escHtml(this.dateLabel(e)) || '<span style="color:var(--color-text-hint)">-</span>'}</td>
          <td class="list-cell-title"><span class="list-cell-display">${escHtml(e.name)}</span></td>
          <td>${escHtml(e.event_kind || '')}</td>
          <td>
            <select class="list-status-select exh-decision" data-id="${e.id}" style="font-size:var(--vn-text-caption-size);padding:2px 6px;background:var(--color-bg-secondary);color:var(--color-text-primary);border:0.5px solid var(--color-border);border-radius:6px;cursor:pointer;">
              ${this.DECISIONS.map(d => `<option value="${d}" ${e.decision === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
          </td>
          <td class="exh-reason">${escHtml(e.decision_reason || '')}</td>
          <td>${escHtml(e.owner_name || '')}</td>
          <td style="color:var(--color-text-muted);">${escHtml(lastYear(e))}</td>
        </tr>
      `).join('')}
    `).join('');

    return `
      <div class="list-view-wrap">
        <table class="list-view-table exh-table">
          <thead>
            <tr><th>일자</th><th>행사명</th><th>유형</th><th>결정</th><th>사유</th><th>담당</th><th>작년</th></tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--color-text-muted);">검토한 행사가 없습니다</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  },

  _bindListEvents(content) {
    const rerender = () => this.renderList(content);

    content.querySelectorAll('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
      this.mode = btn.dataset.mode;
      rerender();
    }));

    content.querySelector('#exh-filter-all')?.addEventListener('click', () => {
      this.filterYears = []; this.filterKinds = []; this.filterProducts = []; this.query = '';
      rerender();
    });

    const dropdown = content.querySelector('#exh-filter-dropdown');
    content.querySelector('#exh-filter-toggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
    });
    dropdown?.addEventListener('click', (e) => e.stopPropagation());
    // 바깥 클릭으로 필터 닫기 (문서 리스너는 한 번만 등록)
    if (!this._docBound) {
      document.addEventListener('click', () => {
        const d = document.getElementById('exh-filter-dropdown');
        if (d) d.style.display = 'none';
      });
      this._docBound = true;
    }

    content.querySelector('#exh-filter-reset')?.addEventListener('click', () => {
      dropdown.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = false; });
    });
    content.querySelector('#exh-filter-apply')?.addEventListener('click', () => {
      const vals = (attr) => [...dropdown.querySelectorAll(`input[${attr}]:checked`)].map(cb => cb.getAttribute(attr));
      this.filterYears = vals('data-f-year');
      this.filterKinds = vals('data-f-kind');
      this.filterProducts = vals('data-f-product');
      rerender();
    });

    content.querySelectorAll('[data-rm-year]').forEach(t => t.addEventListener('click', () => {
      this.filterYears = this.filterYears.filter(v => v !== t.dataset.rmYear); rerender();
    }));
    content.querySelectorAll('[data-rm-kind]').forEach(t => t.addEventListener('click', () => {
      this.filterKinds = this.filterKinds.filter(v => v !== t.dataset.rmKind); rerender();
    }));
    content.querySelectorAll('[data-rm-product]').forEach(t => t.addEventListener('click', () => {
      this.filterProducts = this.filterProducts.filter(v => v !== t.dataset.rmProduct); rerender();
    }));

    // 검색은 입력이 멈추면 반영하고 커서를 유지한다
    const search = content.querySelector('#exh-search');
    let timer = null;
    search?.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.query = search.value;
        rerender();
        const s = document.getElementById('exh-search');
        if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
      }, 250);
    });

    content.querySelector('#exh-export-csv')?.addEventListener('click', () => this.exportCsv());
    content.querySelector('#exh-export-copy')?.addEventListener('click', () => this.exportCopy());

    content.querySelectorAll('.list-row').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('select')) return;
        this.openDetail(row.dataset.id);
      });
    });

    // 검토 목록에서 결정 바로 바꾸기. 참가로 바꾸면 팀 캘린더에 자동 등록된다.
    content.querySelectorAll('.exh-decision').forEach(sel => {
      sel.addEventListener('change', async () => {
        try {
          await API.patch(`/exhibitions/${sel.dataset.id}`, { decision: sel.value });
          const item = this.items.find(x => String(x.id) === sel.dataset.id);
          if (item) item.decision = sel.value;
          App.toast(sel.value === '참가' ? '참가로 바꿨습니다. 팀 캘린더에 등록됩니다.' : '결정을 바꿨습니다.', 'success');
        } catch (err) {
          App.toast(err.message || '변경 실패', 'error');
          await this.load();
          rerender();
        }
      });
    });
  },

  // ───────── 내보내기 (사업팀 제안서용) ─────────
  exportRows() {
    const header = ['연도', '일자', '행사명', '유형', '참가 형태', '장소', '주최', '출품 제품', '백월 문구', '부스 방문', '상담', 'DB'];
    const rows = this.getFiltered().map(e => [
      e.year, this.dateLabel(e, true), e.name, e.event_kind || '',
      [e.participation_form, e.partner_name].filter(Boolean).join(' / '),
      e.venue || '', e.organizer || '', this.productNames(e),
      [e.backwall_main, e.backwall_sub].filter(Boolean).join(' / '),
      e.booth_visitors ?? '', e.consult_count ?? '', e.db_count ?? '',
    ]);
    return [header, ...rows];
  },

  exportCsv() {
    const esc = (v) => {
      const s = String(v ?? '');
      const Q = String.fromCharCode(34); // 큰따옴표
      return /[\x22,\n]/.test(s) ? `${Q}${s.replace(/\x22/g, Q + Q)}${Q}` : s;
    };
    const csv = '﻿' + this.exportRows().map(r => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `전시회_참가이력_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },

  exportCopy() {
    const tsv = this.exportRows().map(r => r.map(v => String(v ?? '').replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
    const done = () => App.toast(`${this.getFiltered().length}건을 복사했습니다. 엑셀이나 문서에 붙여넣으세요.`, 'success');
    if (navigator.clipboard) navigator.clipboard.writeText(tsv).then(done).catch(() => App._fallbackCopy(tsv, done));
    else App._fallbackCopy(tsv, done);
  },

  // ───────── 상세 팝오버 ─────────
  async openDetail(id) {
    let e;
    try {
      const res = await API.get(`/exhibitions/${id}`);
      e = res.data;
    } catch (err) {
      App.toast(err.message || '행사를 불러오지 못했습니다.', 'error');
      return;
    }
    App.setDeepLink('exhibitions', e.id);
    document.querySelector('.exh-detail-overlay')?.remove();

    const label = (t) => `<div style="font-size:var(--vn-text-caption-size);font-weight:700;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:0.3px;margin-bottom:6px;">${t}</div>`;
    const field = (t, v) => `<div>${label(t)}<div style="font-size:var(--vn-text-body-size);line-height:1.5;">${v || '<span style="color:var(--color-text-hint)">-</span>'}</div></div>`;
    const block = (t, v) => (v ? `
      <div style="margin-bottom:16px;">
        ${label(t)}
        <div style="font-size:var(--vn-text-body-size);line-height:1.6;white-space:pre-wrap;background:var(--color-bg-secondary);padding:10px 12px;border-radius:8px;">${escHtml(v)}</div>
      </div>` : '');

    const keyFiles = (e.files || []).filter(f => f.is_key);
    const keyImages = keyFiles.filter(f => this.isImage(f));
    const keyOthers = keyFiles.filter(f => !this.isImage(f));
    const booth = [e.booth_no && `부스 ${e.booth_no}`, e.booth_size].filter(Boolean).join(', ');
    const backwall = [e.backwall_main, e.backwall_sub].filter(Boolean).join('\n');
    const showResult = e.decision === '참가' || e.decision === '참관';

    const infoPane = `
      ${showResult ? `
        <div class="exh-metrics">
          <div><span>부스 방문</span><b>${this.num(e.booth_visitors)}</b></div>
          <div><span>상담</span><b>${this.num(e.consult_count)}</b></div>
          <div><span>DB</span><b>${this.num(e.db_count)}</b>${e.db_large_corp != null ? `<em>대기업 ${this.num(e.db_large_corp)}</em>` : ''}</div>
          <div><span>영업 기회</span><b>${this.num(e.opportunity_count)}</b></div>
        </div>` : ''}
      ${keyFiles.length ? `
        <div style="margin-bottom:16px;">
          ${label('핵심 자료')}
          ${keyImages.length ? `<div class="exh-gallery">${keyImages.map(f => `
            <img src="${this.fileUrl(f.id, true)}" alt="${escHtml(f.filename)}" title="${escHtml(f.filename)}" data-lightbox="${f.id}" loading="lazy">
          `).join('')}</div>` : ''}
          ${keyOthers.map(f => this.fileRow(f, false)).join('')}
        </div>` : ''}
      ${block('백월 문구', backwall)}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;">
        ${field('일자', escHtml(this.dateLabel(e, true)))}
        ${field('장소', escHtml([e.venue, e.region].filter(Boolean).join(', ')))}
        ${field('주최', escHtml(e.organizer || ''))}
        ${field('참가 형태', escHtml([e.participation_form, e.partner_name].filter(Boolean).join(', ')))}
        ${booth ? field('부스', escHtml(booth)) : ''}
        ${field('출품 제품', escHtml(this.productNames(e)))}
        ${field('담당자', escHtml(e.owner_name || ''))}
        ${e.homepage ? field('홈페이지', `<a href="${escHtml(e.homepage)}" target="_blank" rel="noopener">${escHtml(e.homepage)}</a>`) : ''}
      </div>
      ${block('시연 내용', e.demo_text)}
      ${block('발표 내용', e.session_text)}
      ${block('배포 자료', e.material_text)}
      ${block('주요 방문 기업', e.key_companies)}
      ${block('후속 조치', e.followup)}
      ${this.editor ? block('검토 사유', e.decision_reason) : ''}
      ${this.editor ? block('메모', e.memo) : ''}
    `;

    const historyPane = (e.siblings || []).length ? (e.siblings || []).map(s => `
      <div class="exh-sibling" data-open="${s.id}">
        <b>${s.year}</b>
        <span style="flex:1;">${escHtml(s.name)}</span>
        ${this.decisionBadge(s.decision)}
        <span class="exh-sub" style="min-width:72px;text-align:right;">DB ${this.num(s.db_count)}</span>
      </div>
    `).join('') : '<div class="exh-empty">다른 해 기록이 없습니다</div>';

    const overlay = document.createElement('div');
    overlay.className = 'popover-overlay exh-detail-overlay';
    overlay.innerHTML = `
      <div class="popover task-detail-popover" style="max-width:640px;width:92%;max-height:88vh;display:flex;flex-direction:column;" role="dialog" aria-modal="true">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px;flex-shrink:0;">
          <div style="flex:1;padding-right:16px;">
            <div style="margin-bottom:8px;">${categoryTag(e.event_kind || '전시회')}</div>
            <div style="font-size:var(--vn-text-heading-1-size);font-weight:700;line-height:1.4;color:var(--color-text-primary);">${escHtml(e.name)}</div>
            ${this.editor ? `
              <button class="vn-btn vn-btn--sm" id="exh-edit-btn" style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M11.5 1.5l3 3-9 9H2.5v-3l9-9z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>
                행사 수정
              </button>` : ''}
          </div>
          <button class="popover-close" id="exh-detail-close" style="flex-shrink:0;" aria-label="닫기"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></button>
        </div>

        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;flex-shrink:0;">
          ${this.decisionBadge(e.decision)}
          <span class="badge badge-skip">${e.year}</span>
          ${this.needsResult(e) ? '<span class="badge badge-warn">결과 미작성</span>' : ''}
        </div>

        <div class="detail-tabs" style="flex-shrink:0;">
          <button class="detail-tab active" data-tab="info">상세</button>
          ${this.editor ? `<button class="detail-tab" data-tab="logs">진행 기록 ${e.logs.length ? `<span class="exh-count">${e.logs.length}</span>` : ''}</button>` : ''}
          <button class="detail-tab" data-tab="files">자료 ${e.files.length ? `<span class="exh-count">${e.files.length}</span>` : ''}</button>
          ${this.editor ? '<button class="detail-tab" data-tab="ops">비용과 인력</button>' : ''}
          <button class="detail-tab" data-tab="history">다른 해 ${e.siblings.length ? `<span class="exh-count">${e.siblings.length}</span>` : ''}</button>
        </div>

        <div class="detail-tab-content" style="flex:1;overflow-y:auto;padding-top:16px;">
          <div class="detail-tab-pane active" data-pane="info">${infoPane}</div>
          ${this.editor ? `<div class="detail-tab-pane" data-pane="logs" style="display:none;">${this.logsPane(e)}</div>` : ''}
          <div class="detail-tab-pane" data-pane="files" style="display:none;">${this.filesPane(e)}</div>
          ${this.editor ? `<div class="detail-tab-pane" data-pane="ops" style="display:none;">${this.opsPane(e)}</div>` : ''}
          <div class="detail-tab-pane" data-pane="history" style="display:none;">${historyPane}</div>
        </div>

        <div style="display:flex;justify-content:space-between;padding-top:16px;border-top:1px solid var(--color-border);flex-shrink:0;margin-top:4px;">
          ${this.editor ? '<button class="vn-btn vn-btn--danger" id="exh-delete-btn">삭제</button>' : '<span></span>'}
          <button class="vn-btn" id="exh-detail-close-btn">닫기</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.querySelector('#exh-detail-close').addEventListener('click', close);
    overlay.querySelector('#exh-detail-close-btn').addEventListener('click', close);
    overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });
    overlay.querySelector('#exh-edit-btn')?.addEventListener('click', () => { close(); this.openForm(e); });
    overlay.querySelector('#exh-delete-btn')?.addEventListener('click', async () => {
      const ok = await App.confirm(`"${e.name}" (${e.year}) 행사를 삭제할까요? 진행 기록, 파일, 연결된 캘린더 일정도 함께 지워집니다.`);
      if (!ok) return;
      try {
        await API.del(`/exhibitions/${e.id}`);
        close();
        App.toast('삭제했습니다.', 'success');
        await this.refresh();
      } catch (err) { App.toast(err.message || '삭제 실패', 'error'); }
    });

    overlay.querySelectorAll('.detail-tab').forEach(btn => btn.addEventListener('click', () => {
      overlay.querySelectorAll('.detail-tab').forEach(b => b.classList.remove('active'));
      overlay.querySelectorAll('.detail-tab-pane').forEach(p => { p.style.display = 'none'; p.classList.remove('active'); });
      btn.classList.add('active');
      const pane = overlay.querySelector(`.detail-tab-pane[data-pane="${btn.dataset.tab}"]`);
      if (pane) { pane.style.display = ''; pane.classList.add('active'); }
      this._activeTab = btn.dataset.tab;
    }));
    if (this._reopenTab) {
      overlay.querySelector(`.detail-tab[data-tab="${this._reopenTab}"]`)?.click();
      this._reopenTab = null;
    }

    overlay.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', () => this.openDetail(el.dataset.open)));
    this._bindFileEvents(overlay, e);
    if (this.editor) {
      this._bindLogEvents(overlay, e);
      this._bindOpsEvents(overlay, e);
    }
  },

  // 같은 탭을 유지한 채 상세를 다시 그린다 (기록, 파일 추가 후)
  async reopen(id) {
    this._reopenTab = this._activeTab;
    await this.openDetail(id);
    this.refresh(false);
  },

  async refresh(withDetailClose = true) {
    await this.load();
    if (App.currentView === 'exhibitions') this.renderList(document.getElementById('content'));
    if (withDetailClose) this._activeTab = null;
  },

  // ───────── 파일 ─────────
  fileRow(f, editable) {
    const size = f.filesize ? TasksView._formatFileSize(Number(f.filesize)) : '';
    const viewable = this.isImage(f) || this.isPdf(f);
    return `
      <div class="attachment-item exh-file" data-file-id="${f.id}">
        ${this.isImage(f)
          ? `<img class="exh-file-thumb" src="${this.fileUrl(f.id, true)}" alt="" data-lightbox="${f.id}" loading="lazy">`
          : `<span class="attachment-icon">${this.isPdf(f) ? 'PDF' : '파일'}</span>`}
        <a href="${this.fileUrl(f.id, viewable)}" ${this.isImage(f) ? `data-lightbox="${f.id}"` : 'target="_blank" rel="noopener"'} class="attachment-name">${escHtml(f.filename)}</a>
        ${size ? `<span class="attachment-size">${size}</span>` : ''}
        ${viewable ? `<a href="${this.fileUrl(f.id, false)}" class="exh-file-act" title="내려받기">받기</a>` : ''}
        ${editable ? `
          <button class="exh-file-act exh-key-toggle ${f.is_key ? 'on' : ''}" data-key="${f.is_key ? '1' : '0'}" title="핵심 자료는 사업팀에도 보입니다">${f.is_key ? '핵심 자료' : '핵심 지정'}</button>
          ${this.isImage(f) ? '<button class="exh-file-act exh-cover-btn" title="목록 썸네일로 사용">대표 사진</button>' : ''}
          <button class="attachment-del" title="삭제" aria-label="삭제"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></button>
        ` : ''}
      </div>
    `;
  },

  filesPane(e) {
    const files = e.files || [];
    const upload = this.editor ? `
      <div class="attachment-upload" style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
        <input type="file" id="exh-file-input" style="display:none" multiple>
        <button class="vn-btn" id="exh-file-btn">파일 올리기</button>
        <label style="display:flex;align-items:center;gap:5px;font-size:var(--vn-text-body-sm-size);color:var(--color-text-muted);cursor:pointer;">
          <input type="checkbox" id="exh-file-key" checked style="width:auto;height:auto;margin:0;accent-color:var(--color-primary);">
          핵심 자료로 올리기
        </label>
      </div>
      <div class="exh-hint">핵심 자료는 사업팀 등 마케팅 외 사용자에게도 보입니다. 인보이스, 통장사본 같은 내부 서류는 핵심 지정을 끄고 올려 주세요.</div>
    ` : '';
    return upload + (files.length
      ? `<div class="attachment-list">${files.map(f => this.fileRow(f, this.editor)).join('')}</div>`
      : '<div class="exh-empty">올린 자료가 없습니다</div>');
  },

  async uploadFiles(editionId, files, { isKey = false, logId = null } = {}) {
    for (const file of files) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('edition_id', editionId);
      fd.append('is_key', isKey ? 'true' : 'false');
      if (logId) fd.append('log_id', logId);
      await API.upload('/exhibitions/files', fd);
    }
  },

  _bindFileEvents(overlay, e) {
    // 이미지는 새 창 대신 화면 안에서 크게 본다
    overlay.querySelectorAll('[data-lightbox]').forEach(el => el.addEventListener('click', (ev) => {
      ev.preventDefault();
      const f = (e.files || []).find(x => String(x.id) === el.dataset.lightbox);
      if (f) this.openLightbox(f);
    }));

    if (!this.editor) return;
    const input = overlay.querySelector('#exh-file-input');
    overlay.querySelector('#exh-file-btn')?.addEventListener('click', () => input?.click());
    input?.addEventListener('change', async () => {
      if (!input.files.length) return;
      try {
        App.toast('올리고 있습니다', 'info');
        await this.uploadFiles(e.id, input.files, { isKey: overlay.querySelector('#exh-file-key')?.checked });
        App.toast('파일을 올렸습니다.', 'success');
        this.reopen(e.id);
      } catch (err) { App.toast(err.message || '업로드 실패', 'error'); }
    });

    overlay.querySelectorAll('.exh-key-toggle').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.closest('[data-file-id]').dataset.fileId;
      try {
        await API.patch(`/exhibitions/files/${id}`, { is_key: btn.dataset.key !== '1' });
        this.reopen(e.id);
      } catch (err) { App.toast(err.message || '변경 실패', 'error'); }
    }));

    overlay.querySelectorAll('.exh-cover-btn').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.closest('[data-file-id]').dataset.fileId;
      try {
        await API.patch(`/exhibitions/${e.id}`, { cover_file_id: id });
        App.toast('대표 사진으로 지정했습니다.', 'success');
        this.refresh(false);
      } catch (err) { App.toast(err.message || '변경 실패', 'error'); }
    }));

    overlay.querySelectorAll('.exh-file .attachment-del').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.closest('[data-file-id]').dataset.fileId;
      if (!await App.confirm('이 파일을 삭제할까요?')) return;
      try {
        await API.del(`/exhibitions/files/${id}`);
        this.reopen(e.id);
      } catch (err) { App.toast(err.message || '삭제 실패', 'error'); }
    }));
  },

  openLightbox(f) {
    const box = document.createElement('div');
    box.className = 'exh-lightbox';
    box.innerHTML = `
      <img src="${this.fileUrl(f.id, true)}" alt="${escHtml(f.filename)}">
      <div class="exh-lightbox-bar">
        <span>${escHtml(f.filename)}</span>
        <a href="${this.fileUrl(f.id, false)}">내려받기</a>
      </div>
    `;
    const close = () => { box.remove(); document.removeEventListener('keydown', onKey, true); };
    // 상세 팝오버보다 먼저 Esc를 받아 사진만 닫는다
    const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopImmediatePropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    box.addEventListener('click', (ev) => { if (!ev.target.closest('a')) close(); });
    document.body.appendChild(box);
  },

  // ───────── 진행 기록 ─────────
  logsPane(e) {
    const filesByLog = {};
    (e.files || []).forEach(f => { if (f.log_id) (filesByLog[f.log_id] = filesByLog[f.log_id] || []).push(f); });
    const list = (e.logs || []).map(l => `
      <div class="exh-log" data-log-id="${l.id}">
        <div class="exh-log-head">
          <span class="exh-log-date">${this._d(l.log_date)}</span>
          <b>${escHtml(l.title)}</b>
          <span style="flex:1;"></span>
          <span class="exh-sub">${escHtml(l.author_name || '')}</span>
          <button class="exh-file-act exh-log-edit">수정</button>
          <button class="attachment-del exh-log-del" title="삭제" aria-label="삭제"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></button>
        </div>
        ${l.body ? `<div class="exh-log-body">${escHtml(l.body)}</div>` : ''}
        ${(filesByLog[l.id] || []).map(f => this.fileRow(f, false)).join('')}
      </div>
    `).join('');

    return `
      <div class="exh-hint" style="margin-bottom:12px;">처음 검토부터 결과 보고까지, 무엇을 확인하고 정했는지 날짜순으로 남깁니다. 여기 붙인 파일은 마케팅본부만 봅니다.</div>
      ${list || '<div class="exh-empty">진행 기록이 없습니다</div>'}
      <div class="exh-log-add">
        <div style="display:flex;gap:6px;">
          <input type="date" id="exh-log-date" value="${new Date().toISOString().slice(0, 10)}" style="width:140px;">
          <input type="text" id="exh-log-title" list="exh-log-steps" placeholder="제목 (예: 부스 신청)" style="flex:1;">
          <datalist id="exh-log-steps">${this.LOG_STEPS.map(s => `<option value="${s}">`).join('')}</datalist>
        </div>
        <textarea id="exh-log-body" rows="3" placeholder="확인한 내용, 결정한 내용"></textarea>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="file" id="exh-log-files" multiple style="flex:1;font-size:var(--vn-text-body-sm-size);">
          <button class="vn-btn vn-btn--sm vn-btn--primary" id="exh-log-add-btn">기록 추가</button>
        </div>
      </div>
    `;
  },

  _bindLogEvents(overlay, e) {
    let busy = false;
    overlay.querySelector('#exh-log-add-btn')?.addEventListener('click', async () => {
      if (busy) return;
      const log_date = overlay.querySelector('#exh-log-date').value;
      const title = overlay.querySelector('#exh-log-title').value.trim();
      const body = overlay.querySelector('#exh-log-body').value;
      const files = overlay.querySelector('#exh-log-files').files;
      if (!log_date || !title) { App.toast('날짜와 제목을 입력해 주세요.', 'error'); return; }
      busy = true;
      try {
        const res = await API.post('/exhibitions/logs', { edition_id: e.id, log_date, title, body });
        if (files.length) await this.uploadFiles(e.id, files, { logId: res.data.id });
        this.reopen(e.id);
      } catch (err) {
        App.toast(err.message || '기록 추가 실패', 'error');
      } finally { busy = false; }
    });

    overlay.querySelectorAll('.exh-log-del').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.closest('[data-log-id]').dataset.logId;
      if (!await App.confirm('이 기록을 삭제할까요? 붙인 파일은 자료 탭에 남습니다.')) return;
      try {
        await API.del(`/exhibitions/logs/${id}`);
        this.reopen(e.id);
      } catch (err) { App.toast(err.message || '삭제 실패', 'error'); }
    }));

    // 수정은 해당 기록 자리에서 바로 고친다
    overlay.querySelectorAll('.exh-log-edit').forEach(btn => btn.addEventListener('click', () => {
      const wrap = btn.closest('[data-log-id]');
      const log = e.logs.find(l => String(l.id) === wrap.dataset.logId);
      wrap.innerHTML = `
        <div class="exh-log-add" style="margin:0;">
          <div style="display:flex;gap:6px;">
            <input type="date" class="el-date" value="${this._d(log.log_date)}" style="width:140px;">
            <input type="text" class="el-title" list="exh-log-steps" value="${escHtml(log.title)}" style="flex:1;">
          </div>
          <textarea class="el-body" rows="3">${escHtml(log.body || '')}</textarea>
          <div style="display:flex;justify-content:flex-end;gap:6px;">
            <button class="vn-btn vn-btn--sm el-cancel">취소</button>
            <button class="vn-btn vn-btn--sm vn-btn--primary el-save">저장</button>
          </div>
        </div>
      `;
      wrap.querySelector('.el-cancel').addEventListener('click', () => this.reopen(e.id));
      wrap.querySelector('.el-save').addEventListener('click', async () => {
        try {
          await API.put(`/exhibitions/logs/${log.id}`, {
            log_date: wrap.querySelector('.el-date').value,
            title: wrap.querySelector('.el-title').value.trim(),
            body: wrap.querySelector('.el-body').value,
          });
          this.reopen(e.id);
        } catch (err) { App.toast(err.message || '저장 실패', 'error'); }
      });
    }));
  },

  // ───────── 비용과 인력 ─────────
  opsPane(e) {
    const costs = e.costs || [];
    const total = costs.reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const input = (cls, ph, w) => `<input type="text" class="${cls}" placeholder="${ph}" style="${w ? `width:${w};` : 'flex:1;'}min-width:0;">`;
    return `
      <div style="font-size:var(--vn-text-caption-size);font-weight:700;color:var(--color-text-muted);letter-spacing:0.3px;margin-bottom:8px;">비용 ${costs.length ? `<span style="font-weight:500;">합계 ${total.toLocaleString('ko-KR')}원</span>` : ''}</div>
      <table class="list-view-table exh-mini-table">
        <tbody>
          ${costs.map(c => `
            <tr data-cost-id="${c.id}">
              <td>${escHtml(c.item)}</td>
              <td class="exh-num">${c.amount != null ? Number(c.amount).toLocaleString('ko-KR') + '원' : '-'}</td>
              <td class="exh-sub">${escHtml(c.memo || '')}</td>
              <td style="width:28px;"><button class="attachment-del exh-cost-del" title="삭제" aria-label="삭제"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></button></td>
            </tr>`).join('') || '<tr><td colspan="4" class="exh-empty">비용 항목이 없습니다</td></tr>'}
        </tbody>
      </table>
      <div style="display:flex;gap:6px;margin:8px 0 24px;">
        ${input('exh-cost-item', '항목 (예: 부스비)')}${input('exh-cost-amount', '금액', '110px')}${input('exh-cost-memo', '메모')}
        <button class="vn-btn vn-btn--sm exh-cost-add">추가</button>
      </div>

      <div style="font-size:var(--vn-text-caption-size);font-weight:700;color:var(--color-text-muted);letter-spacing:0.3px;margin-bottom:8px;">인력과 연락처</div>
      <table class="list-view-table exh-mini-table">
        <tbody>
          ${(e.people || []).map(p => `
            <tr data-person-id="${p.id}">
              <td class="exh-sub" style="width:90px;">${escHtml(p.role || '')}</td>
              <td>${escHtml(p.name)}</td>
              <td class="exh-sub">${escHtml(p.org || '')}</td>
              <td class="exh-sub">${escHtml(p.contact || '')}</td>
              <td style="width:28px;"><button class="attachment-del exh-person-del" title="삭제" aria-label="삭제"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-x"/></svg></button></td>
            </tr>`).join('') || '<tr><td colspan="5" class="exh-empty">등록된 인력이 없습니다</td></tr>'}
        </tbody>
      </table>
      <div style="display:flex;gap:6px;margin-top:8px;">
        ${input('exh-p-role', '역할 (예: 부스 운영)', '120px')}${input('exh-p-name', '이름', '90px')}${input('exh-p-org', '소속')}${input('exh-p-contact', '연락처')}
        <button class="vn-btn vn-btn--sm exh-person-add">추가</button>
      </div>
      <div class="exh-hint" style="margin-top:12px;">주최 사이트 비밀번호 같은 로그인 정보는 적지 마세요. 변경 이력에 그대로 남습니다.</div>
    `;
  },

  _bindOpsEvents(overlay, e) {
    const val = (cls) => overlay.querySelector(`.${cls}`)?.value.trim() || '';
    overlay.querySelector('.exh-cost-add')?.addEventListener('click', async () => {
      if (!val('exh-cost-item')) { App.toast('항목명을 입력해 주세요.', 'error'); return; }
      try {
        await API.post('/exhibitions/costs', { edition_id: e.id, item: val('exh-cost-item'), amount: val('exh-cost-amount'), memo: val('exh-cost-memo') });
        this.reopen(e.id);
      } catch (err) { App.toast(err.message || '추가 실패', 'error'); }
    });
    overlay.querySelector('.exh-person-add')?.addEventListener('click', async () => {
      if (!val('exh-p-name')) { App.toast('이름을 입력해 주세요.', 'error'); return; }
      try {
        await API.post('/exhibitions/people', { edition_id: e.id, role: val('exh-p-role'), name: val('exh-p-name'), org: val('exh-p-org'), contact: val('exh-p-contact') });
        this.reopen(e.id);
      } catch (err) { App.toast(err.message || '추가 실패', 'error'); }
    });
    overlay.querySelectorAll('.exh-cost-del').forEach(btn => btn.addEventListener('click', async () => {
      await API.del(`/exhibitions/costs/${btn.closest('[data-cost-id]').dataset.costId}`).catch(() => {});
      this.reopen(e.id);
    }));
    overlay.querySelectorAll('.exh-person-del').forEach(btn => btn.addEventListener('click', async () => {
      await API.del(`/exhibitions/people/${btn.closest('[data-person-id]').dataset.personId}`).catch(() => {});
      this.reopen(e.id);
    }));
  },

  // ───────── 등록, 수정 폼 (슬라이드 패널) ─────────
  async openForm(item) {
    const isEdit = !!item;
    if (isEdit) App.setDeepLink('exhibitions', item.id);
    try {
      const res = await API.get('/exhibitions/lines');
      this.lines = res.data || [];
    } catch { this.lines = []; }

    const e = item || { decision: '검토중', event_kind: '전시회', year: new Date().getFullYear(), products: [] };
    const v = (k) => escHtml(e[k] ?? '');
    const opt = (list, sel, blank) => (blank ? `<option value="">${blank}</option>` : '') +
      list.map(x => `<option value="${x}" ${sel === x ? 'selected' : ''}>${x}</option>`).join('');
    const section = (t) => `<div class="exh-form-section">${t}</div>`;
    const numInput = (id, k, label) => `
      <div class="form-group"><label>${label}</label><input type="number" min="0" id="${id}" value="${e[k] ?? ''}" placeholder="모르면 비워 두기"></div>`;
    const lineNames = [...new Set(this.lines.map(l => l.name))];

    const html = `
      <div class="form-group">
        <label>행사명 *</label>
        <input type="text" id="ef-name" list="ef-line-list" value="${v('name')}" placeholder="예: SEDEX 2026" autocomplete="off">
        <datalist id="ef-line-list">${lineNames.map(n => `<option value="${escHtml(n)}">`).join('')}</datalist>
        <input type="hidden" id="ef-line-id" value="">
        <div id="ef-line-hint" style="font-size:var(--vn-text-caption-size);color:var(--color-text-hint);margin-top:4px;">지난 행사명을 고르면 주최, 장소, 홈페이지를 채우고 다른 해 기록과 연결합니다.</div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>시작일</label><input type="date" id="ef-start" value="${this._d(e.start_date)}"></div>
        <div class="form-group"><label>종료일</label><input type="date" id="ef-end" value="${this._d(e.end_date)}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>연도 (날짜 미정일 때)</label><input type="number" id="ef-year" value="${v('year')}"></div>
        <div class="form-group"><label>일정 메모</label><input type="text" id="ef-date-text" value="${v('date_text')}" placeholder="예: 11월 중순 예정"></div>
      </div>
      <div class="form-group">
        <label>결정</label>
        <div class="radio-group">
          ${this.DECISIONS.map(d => `<label><input type="radio" name="ef-decision" value="${d}" ${e.decision === d ? 'checked' : ''}>${d}</label>`).join('')}
        </div>
        <div style="font-size:var(--vn-text-caption-size);color:var(--color-text-hint);margin-top:4px;">참가로 정하면 팀 캘린더와 외부 공개 캘린더에 행사 일정이 자동으로 들어갑니다.</div>
      </div>
      <div class="form-group"><label>결정 사유</label><textarea id="ef-reason" style="height:64px;" placeholder="참가, 불참 이유 (마케팅본부만 봄)">${v('decision_reason')}</textarea></div>

      ${section('행사 정보')}
      <div class="form-row">
        <div class="form-group"><label>유형</label><select id="ef-kind">${opt(this.KINDS, e.event_kind)}</select></div>
        <div class="form-group"><label>참가 형태</label><select id="ef-form">${opt(this.FORMS, e.participation_form, '선택')}</select></div>
      </div>
      <div class="form-group" id="ef-partner-wrap"><label>파트너사 또는 공동관 주관</label><input type="text" id="ef-partner" value="${v('partner_name')}"></div>
      <div class="form-row">
        <div class="form-group"><label>장소</label><input type="text" id="ef-venue" value="${v('venue')}" placeholder="예: 코엑스 A홀"></div>
        <div class="form-group"><label>지역</label><input type="text" id="ef-region" value="${v('region')}" placeholder="예: 서울, 미국"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>주최</label><input type="text" id="ef-organizer" value="${v('organizer')}"></div>
        <div class="form-group"><label>담당자</label><select id="ef-owner">${App.assignableUserOptions(e.owner_id)}</select></div>
      </div>
      <div class="form-group"><label>홈페이지</label><input type="text" id="ef-homepage" value="${v('homepage')}" placeholder="https://"></div>

      ${section('부스와 출품')}
      <div id="ef-booth-wrap">
        <div class="form-row">
          <div class="form-group"><label>부스 번호</label><input type="text" id="ef-booth-no" value="${v('booth_no')}"></div>
          <div class="form-group"><label>부스 규모</label><input type="text" id="ef-booth-size" value="${v('booth_size')}" placeholder="예: 독립 4부스, 36㎡"></div>
        </div>
        <div class="form-group"><label>백월 메인 문구</label><input type="text" id="ef-bw-main" value="${v('backwall_main')}"></div>
        <div class="form-group"><label>백월 서브 문구</label><textarea id="ef-bw-sub" style="height:64px;">${v('backwall_sub')}</textarea></div>
      </div>
      <div class="form-group">
        <label>출품 제품</label>
        <div class="radio-group">
          ${App.products.map(p => `<label><input type="checkbox" class="ef-product" value="${p.id}" ${(e.products || []).map(String).includes(String(p.id)) ? 'checked' : ''}>${escHtml(p.name)}</label>`).join('')}
        </div>
      </div>
      <div class="form-group"><label>시연 내용</label><textarea id="ef-demo" style="height:64px;">${v('demo_text')}</textarea></div>
      <div class="form-group"><label>발표 내용</label><textarea id="ef-session" style="height:64px;" placeholder="세션명, 발표자">${v('session_text')}</textarea></div>
      <div class="form-group"><label>배포 자료</label><input type="text" id="ef-material" value="${v('material_text')}" placeholder="예: 리플렛, 브로슈어"></div>

      ${section('결과')}
      <div style="font-size:var(--vn-text-caption-size);color:var(--color-text-hint);margin:-6px 0 12px;">모르는 값은 비워 두세요. 0과 빈 값은 다르게 저장됩니다.</div>
      <div class="form-row">${numInput('ef-visitors', 'booth_visitors', '부스 방문')}${numInput('ef-consult', 'consult_count', '상담')}</div>
      <div class="form-row">${numInput('ef-db', 'db_count', 'DB')}${numInput('ef-db-large', 'db_large_corp', '대기업 DB')}</div>
      <div class="form-row">${numInput('ef-opp', 'opportunity_count', '영업 기회')}<div class="form-group"></div></div>
      <div class="form-group"><label>주요 방문 기업</label><textarea id="ef-companies" style="height:64px;">${v('key_companies')}</textarea></div>
      <div class="form-group"><label>후속 조치</label><textarea id="ef-followup" style="height:64px;">${v('followup')}</textarea></div>
      <div class="form-group"><label>메모</label><textarea id="ef-memo" style="height:64px;" placeholder="마케팅본부만 봄">${v('memo')}</textarea></div>
    `;

    App.openPanel(isEdit ? '행사 수정' : '행사 추가', html, async () => {
      const g = (id) => document.getElementById(id)?.value ?? '';
      const data = {
        name: g('ef-name').trim(),
        line_id: g('ef-line-id') || null,
        start_date: g('ef-start'),
        end_date: g('ef-end'),
        year: g('ef-year'),
        date_text: g('ef-date-text'),
        decision: document.querySelector('input[name="ef-decision"]:checked')?.value || '검토중',
        decision_reason: g('ef-reason'),
        event_kind: g('ef-kind'),
        participation_form: g('ef-form'),
        partner_name: g('ef-partner'),
        venue: g('ef-venue'),
        region: g('ef-region'),
        organizer: g('ef-organizer'),
        owner_id: g('ef-owner'),
        homepage: g('ef-homepage'),
        booth_no: g('ef-booth-no'),
        booth_size: g('ef-booth-size'),
        backwall_main: g('ef-bw-main'),
        backwall_sub: g('ef-bw-sub'),
        products: [...document.querySelectorAll('.ef-product:checked')].map(cb => cb.value),
        demo_text: g('ef-demo'),
        session_text: g('ef-session'),
        material_text: g('ef-material'),
        booth_visitors: g('ef-visitors'),
        consult_count: g('ef-consult'),
        db_count: g('ef-db'),
        db_large_corp: g('ef-db-large'),
        opportunity_count: g('ef-opp'),
        key_companies: g('ef-companies'),
        followup: g('ef-followup'),
        memo: g('ef-memo'),
      };
      if (!data.name) { App.toast('행사명을 입력해 주세요.', 'error'); return false; }
      if (!data.start_date && !data.year) { App.toast('시작일이나 연도를 입력해 주세요.', 'error'); return false; }
      if (data.start_date && data.end_date && data.end_date < data.start_date) {
        App.toast('종료일이 시작일보다 빠릅니다.', 'error'); return false;
      }
      try {
        const res = isEdit
          ? await API.put(`/exhibitions/${item.id}`, data)
          : await API.post('/exhibitions', data);
        App.toast(isEdit ? '행사를 수정했습니다.' : '행사를 등록했습니다.', 'success');
        await this.refresh();
        setTimeout(() => this.openDetail(res.data.id), 250);
      } catch (err) {
        App.toast(err.message || '저장 실패', 'error');
        return false;
      }
    });

    // 참가 형태에 따라 부스, 파트너 칸을 보이거나 숨긴다
    const formSel = document.getElementById('ef-form');
    const syncForm = () => {
      document.getElementById('ef-booth-wrap').style.display = this.NO_BOOTH_FORMS.includes(formSel.value) ? 'none' : '';
      document.getElementById('ef-partner-wrap').style.display = this.PARTNER_FORMS.includes(formSel.value) ? '' : 'none';
    };
    formSel.addEventListener('change', syncForm);
    syncForm();

    // 지난 행사명을 고르면 빈 칸만 채우고 같은 행사로 연결한다
    const nameInput = document.getElementById('ef-name');
    nameInput.addEventListener('change', () => {
      const line = this.lines.find(l => l.name === nameInput.value.trim());
      const hint = document.getElementById('ef-line-hint');
      if (!line) { document.getElementById('ef-line-id').value = ''; return; }
      document.getElementById('ef-line-id').value = line.line_id || '';
      const fill = (id, val) => { const el = document.getElementById(id); if (el && !el.value && val) el.value = val; };
      fill('ef-organizer', line.organizer);
      fill('ef-venue', line.venue);
      fill('ef-region', line.region);
      fill('ef-homepage', line.homepage);
      if (!isEdit && line.event_kind) document.getElementById('ef-kind').value = line.event_kind;
      hint.textContent = `${line.year}년 기록과 같은 행사로 연결합니다.`;
    });
  },
};
