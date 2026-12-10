// 연간 타임라인 뷰
const TimelineView = {
  items: [],
  year: new Date().getFullYear(),
  filterCategory: null,
  sortBy: 'sort_order', // 'sort_order' | 'category' | 'start_month' | 'title'
  _dragSrcId: null,

  async render() {
    const content = document.getElementById('content');
    const actions = document.getElementById('topbar-actions');
    actions.innerHTML = '<button class="vn-btn vn-btn--primary" id="btn-add-timeline"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-plus"/></svg>항목 추가</button>';
    document.getElementById('btn-add-timeline').addEventListener('click', () => this.openForm());

    // 로딩 상태
    content.innerHTML = `
      <div class="loading-state">
        <div class="loading-spinner"></div>
        <span>타임라인을 불러오고 있습니다</span>
      </div>
    `;

    await this.loadData();
    this.renderTimeline(content);
  },

  async loadData() {
    try {
      const res = await API.get(`/timeline?year=${this.year}`);
      this.items = res.data;
    } catch { this.items = []; }
  },

  // 정렬 기준에 따라 아이템 배열 반환
  getSortedItems(items) {
    const arr = [...items];
    if (this.sortBy === 'category') {
      arr.sort((a, b) => (a.category_name || '').localeCompare(b.category_name || '', 'ko'));
    } else if (this.sortBy === 'start_month') {
      arr.sort((a, b) => new Date(a.start_month) - new Date(b.start_month));
    } else if (this.sortBy === 'title') {
      arr.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
    } else {
      // sort_order 기본: 서버에서 이미 정렬되어 있음
      arr.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    }
    return arr;
  },

  renderTimeline(content) {
    const months = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
    const currentMonth = new Date().getMonth(); // 0-indexed
    const currentYear = new Date().getFullYear();

    // 필터
    const filtered = this.filterCategory
      ? this.items.filter(i => i.category_id == this.filterCategory)
      : this.items;

    // 정렬
    const sortedItems = this.getSortedItems(filtered);

    // 카테고리별 그룹 (정렬된 순서 유지를 위해 Map 사용)
    const groups = {};
    for (const item of sortedItems) {
      const catName = item.category_name || '미분류';
      if (!groups[catName]) groups[catName] = { color: item.category_color, items: [] };
      groups[catName].items.push(item);
    }

    // 빠른 필터 버튼 (localStorage 기반)
    const quickCatIds = this._getQuickFilterButtons();
    const quickCatBtns = quickCatIds.map(id => {
      const cat = App.categories.find(c => String(c.id) === String(id));
      if (!cat) return '';
      const isActive = this.filterCategory == cat.id;
      return `<button class="filter-btn ${isActive ? 'active' : ''}" data-quick-tl-cat="${cat.id}">${escHtml(cat.name)}</button>`;
    }).join('');

    // 기어 드롭다운
    const gearDropdownHtml = `
      <div style="position:relative;display:inline-block;">
        <button class="filter-btn" id="tl-gear-btn" title="빠른 필터 설정" style="padding:4px 8px;display:inline-flex;align-items:center;"><svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M6 2h4l.5 2.5 2.12-1.22 1.41 1.42L12.82 6.8 15 7v4l-2.5.5 1.22 2.12-1.42 1.41-2.1-1.21L10 15H6l-.5-2.5-2.12 1.22-1.41-1.42 1.21-2.1L1 10V6l2.5-.5L2.28 3.38l1.42-1.41 2.1 1.21L6 2z" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.2"/></svg></button>
        <div id="tl-gear-dropdown" style="display:none;position:absolute;top:calc(100% + 6px);left:0;z-index:90;background:var(--color-bg-primary);border-radius:10px;padding:12px;min-width:200px;box-shadow:var(--shadow-lg);border:0.5px solid var(--color-border);">
          <div style="font-size:var(--vn-text-caption-size);font-weight:700;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:0.3px;margin-bottom:8px;">빠른 필터 버튼</div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            ${App.categories.map(c => `
              <label style="display:flex;align-items:center;gap:6px;font-size:var(--vn-text-body-sm-size);cursor:pointer;padding:4px 6px;border-radius:6px;color:var(--color-text-primary);">
                <input type="checkbox" data-tl-gear-cat="${c.id}" ${quickCatIds.includes(String(c.id)) ? 'checked' : ''} style="width:auto;height:auto;margin:0;accent-color:var(--color-primary);">
                ${escHtml(c.name)}
              </label>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    // 필터 바
    const filterHtml = `
      <div class="filter-bar">
        <button class="filter-btn ${!this.filterCategory ? 'active' : ''}" data-cat="">전체</button>
        ${quickCatBtns}
        ${gearDropdownHtml}
        <div class="filter-sep"></div>
        <button class="filter-btn" id="btn-prev-year" aria-label="이전 해"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-chevron-left"/></svg></button>
        <span style="font-size:var(--vn-text-body-lg-size);font-weight:700;padding:0 8px;color:var(--color-text-primary)">${this.year}년</span>
        <button class="filter-btn" id="btn-next-year" aria-label="다음 해"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-chevron-right"/></svg></button>
        <div class="filter-sep"></div>
        <span style="font-size:var(--vn-text-body-sm-size);color:var(--color-text-muted);padding:0 4px 0 2px;">정렬:</span>
        <select id="timeline-sort-select" style="background:var(--color-bg-secondary);color:var(--color-text-primary);border:1px solid var(--color-border);border-radius:6px;padding:4px 8px;font-size:var(--vn-text-body-sm-size);cursor:pointer;outline:none;">
          <option value="sort_order" ${this.sortBy === 'sort_order' ? 'selected' : ''}>직접 정렬</option>
          <option value="category"   ${this.sortBy === 'category'   ? 'selected' : ''}>분류</option>
          <option value="start_month" ${this.sortBy === 'start_month' ? 'selected' : ''}>시작월</option>
          <option value="title"      ${this.sortBy === 'title'      ? 'selected' : ''}>이름</option>
        </select>
      </div>
    `;

    if (Object.keys(groups).length === 0) {
      content.innerHTML = filterHtml + `
        <div class="empty-state">
          <div class="empty-state-icon-svg">
            <svg width="48" height="48" viewBox="0 0 16 16" fill="none"><path d="M2 4h12M2 8h12M2 12h8" stroke="currentColor" stroke-width="1" stroke-linecap="round"/><circle cx="13" cy="12" r="2" stroke="currentColor" stroke-width="0.8"/></svg>
          </div>
          <div class="empty-state-title">${this.year}년 타임라인이 없습니다</div>
          <div class="empty-state-desc">첫 계획을 등록해 주세요</div>
          <div class="empty-state-action"><button class="vn-btn vn-btn--primary" id="empty-add-timeline"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-plus"/></svg>항목 추가</button></div>
        </div>
      `;
      content.querySelector('#empty-add-timeline')?.addEventListener('click', () => this.openForm());
    } else {
      // 타임라인 그리드
      const headerRow = `
        <div class="timeline-header">분류 / 업무</div>
        ${months.map(() => `<div class="timeline-header"></div>`).join('')}
      `;
      // 월 헤더 텍스트 복원
      const headerRowFixed = `
        <div class="timeline-header">분류 / 업무</div>
        ${months.map((m) => `<div class="timeline-header">${m}</div>`).join('')}
      `;

      let rowsHtml = '';
      // 정렬된 flat 순서로 rows 생성 (드래그용 data-item-id 보존)
      for (const item of sortedItems) {
        const catName = item.category_name || '미분류';
        const group = groups[catName];
        const startM = new Date(item.start_month).getMonth();
        const endM = new Date(item.end_month).getMonth();
        const isDraggable = this.sortBy === 'sort_order';

        rowsHtml += `
          <div class="timeline-row-label${isDraggable ? ' tl-draggable' : ''}"
               ${isDraggable ? 'draggable="true"' : ''}
               data-item-id="${item.id}"
               data-sort="${item.sort_order ?? 0}">
            ${isDraggable ? `<span class="tl-drag-handle" title="드래그하여 순서 변경">⠿</span>` : ''}
            <span class="category-dot" style="background:${escHtml(group.color || 'var(--vn-color-data-neutral)')}"></span>
            <span>${escHtml(item.title)}</span>
          </div>
        `;

        for (let m = 0; m < 12; m++) {
          const isCurrent = (this.year === currentYear && m === currentMonth);
          const inRange = m >= startM && m <= endM;
          const statusLabel = { planned: '예정', in_progress: '진행 중', done: '완료', tbd: 'TBD' }[item.status] || item.status;
          const tooltip = inRange ? `title="${escHtml(item.title)} (${statusLabel})"` : '';
          rowsHtml += `
            <div class="timeline-cell ${isCurrent ? 'current-month' : ''}"
                 data-item-id="${item.id}" data-month="${m}" ${tooltip}>
              ${inRange ? `<div class="timeline-bar ${item.status}"></div>` : ''}
            </div>
          `;
        }
      }

      content.innerHTML = filterHtml + `
        <div class="timeline-grid" id="timeline-grid">${headerRowFixed}${rowsHtml}</div>
      `;
    }

    // 이벤트 바인딩
    content.querySelectorAll('.filter-btn[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.filterCategory = btn.dataset.cat || null;
        this.renderTimeline(content);
      });
    });

    // 빠른 필터 버튼 토글
    content.querySelectorAll('[data-quick-tl-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const catId = btn.dataset.quickTlCat;
        this.filterCategory = (this.filterCategory == catId) ? null : catId;
        this.renderTimeline(content);
      });
    });

    // 기어 드롭다운 토글
    const tlGearBtn = content.querySelector('#tl-gear-btn');
    const tlGearDropdown = content.querySelector('#tl-gear-dropdown');
    tlGearBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = tlGearDropdown.style.display !== 'none';
      tlGearDropdown.style.display = isOpen ? 'none' : 'block';
    });
    // 이전 리스너 제거 후 재등록 (이벤트 누수 방지)
    if (this._closeTlGearHandler) {
      document.removeEventListener('click', this._closeTlGearHandler);
    }
    this._closeTlGearHandler = (e) => {
      if (tlGearDropdown && !tlGearDropdown.contains(e.target) && e.target !== tlGearBtn) {
        tlGearDropdown.style.display = 'none';
      }
    };
    document.addEventListener('click', this._closeTlGearHandler);
    content.querySelectorAll('[data-tl-gear-cat]').forEach(cb => {
      cb.addEventListener('change', () => {
        const current = this._getQuickFilterButtons();
        const id = cb.dataset.tlGearCat;
        const updated = cb.checked ? [...new Set([...current, id])] : current.filter(x => x !== id);
        this._setQuickFilterButtons(updated);
        this.renderTimeline(content);
      });
    });
    document.getElementById('btn-prev-year')?.addEventListener('click', () => {
      this.year--;
      this.render();
    });
    document.getElementById('btn-next-year')?.addEventListener('click', () => {
      this.year++;
      this.render();
    });

    // 정렬 드롭다운
    document.getElementById('timeline-sort-select')?.addEventListener('change', (e) => {
      this.sortBy = e.target.value;
      this.renderTimeline(content);
    });

    // 셀 더블클릭 -> 수정
    content.querySelectorAll('.timeline-cell[data-item-id]').forEach(cell => {
      cell.addEventListener('dblclick', () => {
        const item = this.items.find(i => i.id == cell.dataset.itemId);
        if (item) this.openForm(item);
      });
    });

    // 행 라벨 클릭 -> 수정 (드래그 핸들 제외)
    content.querySelectorAll('.timeline-row-label').forEach(label => {
      label.style.cursor = 'pointer';
      label.addEventListener('click', (e) => {
        if (e.target.classList.contains('tl-drag-handle')) return;
        const itemId = label.dataset.itemId;
        const item = this.items.find(i => i.id == itemId);
        if (item) this.openForm(item);
      });
    });

    // 드래그 앤 드롭 (sort_order 모드일 때만)
    if (this.sortBy === 'sort_order') {
      this._bindDragReorder(content, sortedItems);
    }
  },

  _bindDragReorder(content, sortedItems) {
    const labels = content.querySelectorAll('.timeline-row-label.tl-draggable');

    labels.forEach(label => {
      label.addEventListener('dragstart', (e) => {
        this._dragSrcId = parseInt(label.dataset.itemId);
        e.dataTransfer.effectAllowed = 'move';
        setTimeout(() => label.classList.add('tl-dragging'), 0);
      });

      label.addEventListener('dragend', () => {
        label.classList.remove('tl-dragging');
        content.querySelectorAll('.tl-drag-over').forEach(el => el.classList.remove('tl-drag-over'));
      });

      label.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        content.querySelectorAll('.tl-drag-over').forEach(el => el.classList.remove('tl-drag-over'));
        if (parseInt(label.dataset.itemId) !== this._dragSrcId) {
          label.classList.add('tl-drag-over');
        }
      });

      label.addEventListener('dragleave', () => {
        label.classList.remove('tl-drag-over');
      });

      label.addEventListener('drop', async (e) => {
        e.preventDefault();
        label.classList.remove('tl-drag-over');
        const srcId = this._dragSrcId;
        const tgtId = parseInt(label.dataset.itemId);
        if (!srcId || srcId === tgtId) return;

        // sortedItems 배열에서 위치 교환
        const srcIdx = sortedItems.findIndex(i => i.id === srcId);
        const tgtIdx = sortedItems.findIndex(i => i.id === tgtId);
        if (srcIdx === -1 || tgtIdx === -1) return;

        // 드래그한 항목을 목표 위치에 삽입
        const arr = [...sortedItems];
        const [moved] = arr.splice(srcIdx, 1);
        arr.splice(tgtIdx, 0, moved);

        // sort_order 재계산
        const reorderPayload = arr.map((item, idx) => ({ id: item.id, sort_order: idx }));

        // items 배열의 sort_order 업데이트
        reorderPayload.forEach(({ id, sort_order }) => {
          const it = this.items.find(i => i.id === id);
          if (it) it.sort_order = sort_order;
        });

        try {
          await API.patch('/timeline/reorder', { items: reorderPayload });
        } catch (err) {
          App.toast('순서 저장에 실패했습니다.', 'error');
        }

        this.renderTimeline(content);
      });
    });
  },

  openForm(item) {
    const isEdit = !!item;
    if (isEdit && item?.id) App.setDeepLink('timeline', item.id);
    const title = isEdit ? '타임라인 수정' : '타임라인 추가';

    const monthOptions = (selected) => {
      let html = '<option value="">선택</option>';
      for (let m = 1; m <= 12; m++) {
        const val = `${this.year}-${String(m).padStart(2,'0')}-01`;
        html += `<option value="${val}" ${selected?.startsWith(`${this.year}-${String(m).padStart(2,'0')}`) ? 'selected' : ''}>${m}월</option>`;
      }
      return html;
    };

    const html = `
      <div class="form-group">
        <label>업무명 *</label>
        <input type="text" id="f-title" value="${escHtml(item?.title || '')}" placeholder="업무명을 입력하세요">
      </div>
      <div class="form-group">
        <label>분류 카테고리</label>
        <select id="f-category">${App.categoryOptions(item?.category_id)}</select>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>시작 월 *</label>
          <select id="f-start">${monthOptions(item?.start_month)}</select>
        </div>
        <div class="form-group">
          <label>종료 월 *</label>
          <select id="f-end">${monthOptions(item?.end_month)}</select>
        </div>
      </div>
      <div class="form-group">
        <label>상태</label>
        <div class="radio-group">
          <label><input type="radio" name="f-status" value="planned" ${(!item || item.status==='planned') ? 'checked' : ''}>예정</label>
          <label><input type="radio" name="f-status" value="in_progress" ${item?.status==='in_progress' ? 'checked' : ''}>진행 중</label>
          <label><input type="radio" name="f-status" value="done" ${item?.status==='done' ? 'checked' : ''}>완료</label>
          <label><input type="radio" name="f-status" value="tbd" ${item?.status==='tbd' ? 'checked' : ''}>TBD</label>
        </div>
      </div>
      <div class="form-group">
        <label>메모</label>
        <textarea id="f-memo" placeholder="메모를 입력하세요">${escHtml(item?.memo || '')}</textarea>
      </div>
      ${isEdit ? '<button class="vn-btn vn-btn--danger" id="f-delete" style="margin-top:8px">삭제</button>' : ''}
    `;

    App.openPanel(title, html, async () => {
      const data = {
        title: document.getElementById('f-title').value.trim(),
        category_id: document.getElementById('f-category').value || null,
        start_month: document.getElementById('f-start').value,
        end_month: document.getElementById('f-end').value,
        status: document.querySelector('input[name="f-status"]:checked').value,
        memo: document.getElementById('f-memo').value,
      };
      if (!data.title || !data.start_month || !data.end_month) {
        App.toast('필수 항목을 입력해주세요.', 'error');
        return false;
      }
      if (isEdit) {
        await API.put(`/timeline/${item.id}`, data);
        App.toast('타임라인이 수정됐습니다.', 'success');
      } else {
        await API.post('/timeline', data);
        App.toast('타임라인이 추가됐습니다.', 'success');
      }
      await this.loadData();
      this.renderTimeline(document.getElementById('content'));
    });

    if (isEdit) {
      document.getElementById('f-delete')?.addEventListener('click', async () => {
        const confirmed = await App.confirm('이 항목을 삭제할까요?');
        if (confirmed) {
          await API.del(`/timeline/${item.id}`);
          App.toast('항목이 삭제됐습니다.', 'info');
          App.closePanel();
          await this.loadData();
          this.renderTimeline(document.getElementById('content'));
        }
      });
    }
  },

  // 빠른 필터 버튼 localStorage 조회
  _getQuickFilterButtons() {
    try {
      const saved = localStorage.getItem('timeline_filter_buttons');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  },

  // 빠른 필터 버튼 localStorage 저장
  _setQuickFilterButtons(ids) {
    try {
      localStorage.setItem('timeline_filter_buttons', JSON.stringify(ids));
    } catch {}
  },
};
