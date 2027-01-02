(function () {
  const LAST_APP_KEY = 'cebirci_kelebek_last_app';
  const AUTO_START_KEY = 'cebirci_kelebek_auto_start';
  const KVKK_ACK_KEY = 'cebirci_kvkk_ack_v1';
  const UPDATE_URLS = [
    'https://raw.githubusercontent.com/Cebirci68/cebirci-kelebek/main/versions.json',
    'https://github.com/Cebirci68/cebirci-kelebek/releases/latest/download/versions.json'
  ];

  const APPS = Array.isArray(window.CEBIRCI_APPS) ? window.CEBIRCI_APPS : [];
  const frames = new Map();
  const androidSafCallbacks = new Map();
  let androidSafSeq = 0;
  let activeAppId = null;
  let latestRemoteRelease = null;
  let latestUpdateAvailable = false;
  let toastTimer = null;
  let minWideTopbarWidth = 0;
  let topbarResizeRaf = 0;
  let activeRosterDetailClass = null;
  let editingRosterStudentNo = null;
  let movingRosterStudentNo = null;
  let rosterSearchQuery = '';
  let activePoolTab = 'courses';
  let poolCourseSearch = '';
  let poolCourseGradeFilter = 'ALL';
  let poolTeacherSearch = '';
  let editingPoolTeacherName = null;
  let editingPoolCourseOldName = null;
  let activeMebPresetId = null;
  let mebPresetSelectedKeys = new Set();
  let mebPresetSearch = '';
  let kvkkRequireAck = false;
  let backupPwResolver = null;

  window.__cebirciAndroidCb = function (cbId, result) {
    const entry = androidSafCallbacks.get(cbId);
    if (!entry) return;
    androidSafCallbacks.delete(cbId);
    clearTimeout(entry.timer);
    entry.resolve(result || { ok: false, error: 'Boş yanıt' });
  };

  function hasAndroidSaf() {
    return Boolean(
      window.CebirciAndroid &&
        typeof window.CebirciAndroid.saveBackupSaf === 'function' &&
        typeof window.CebirciAndroid.openBackupSaf === 'function'
    );
  }

  function callAndroidSaf(invokeFn) {
    return new Promise((resolve) => {
      const cbId = `saf_${Date.now()}_${++androidSafSeq}`;
      const timer = setTimeout(() => {
        if (androidSafCallbacks.has(cbId)) {
          androidSafCallbacks.delete(cbId);
          resolve({ ok: false, error: 'İşlem zaman aşımına uğradı.' });
        }
      }, 180000);
      androidSafCallbacks.set(cbId, { resolve, timer });
      try {
        invokeFn(cbId);
      } catch (err) {
        androidSafCallbacks.delete(cbId);
        clearTimeout(timer);
        resolve({ ok: false, error: (err && err.message) || String(err) });
      }
    });
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(String(text || ''));
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function showToast(msg) {
    const el = document.getElementById('shell-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function getAutoStartAppId() {
    return (APPS[0] && APPS[0].id) || 'kelebek';
  }

  function persistLastAppId(appId) {
    try {
      localStorage.setItem(LAST_APP_KEY, appId);
    } catch (_) {}
    try {
      if (window.cebirciHost && typeof window.cebirciHost.saveGlobalSettings === 'function') {
        const prev = (window.cebirciHost.loadGlobalSettings && window.cebirciHost.loadGlobalSettings()) || {};
        window.cebirciHost.saveGlobalSettings({ ...prev, lastAppId: appId });
      }
    } catch (_) {}
  }

  function renderDropdownApps() {
    const list = document.getElementById('dropdown-app-list');
    if (!list) return;
    list.innerHTML = '';

    APPS.filter((app) => app.id !== activeAppId).forEach((app) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dropdown-item';
      btn.setAttribute('role', 'menuitem');
      btn.dataset.appId = app.id;
      btn.style.setProperty('--tab-accent', app.accent || '#3b82f6');
      btn.style.setProperty('--tab-accent-soft', app.accentSoft || 'rgba(59, 130, 246, 0.24)');
      btn.innerHTML = `${app.iconSvg || ''}<span class="dropdown-item-label">${app.name || app.shortName}</span>`;
      btn.addEventListener('click', () => {
        switchApp(app.id);
        closeTopbarMenu();
      });
      list.appendChild(btn);
    });
  }

  function openTopbarMenu() {
    const dd = document.getElementById('topbar-dropdown');
    const backdrop = document.getElementById('topbar-menu-backdrop');
    const btn = document.getElementById('btn-topbar-menu');
    if (!dd || !backdrop) return;
    dd.hidden = false;
    backdrop.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  function closeTopbarMenu() {
    const dd = document.getElementById('topbar-dropdown');
    const backdrop = document.getElementById('topbar-menu-backdrop');
    const btn = document.getElementById('btn-topbar-menu');
    if (dd) dd.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleTopbarMenu() {
    const dd = document.getElementById('topbar-dropdown');
    if (!dd || dd.hidden) {
      openTopbarMenu();
    } else {
      closeTopbarMenu();
    }
  }

  function updateTopbarMode() {
    const topbar = document.getElementById('cebirci-topbar');
    if (!topbar) return;

    if (!minWideTopbarWidth) {
      const wasCompact = topbar.classList.contains('is-compact-nav');
      if (wasCompact) topbar.classList.remove('is-compact-nav');
      const brand = topbar.querySelector('.topbar-brand');
      const actions = topbar.querySelector('.topbar-actions');
      const brandW = brand ? Math.max(brand.scrollWidth, brand.getBoundingClientRect().width) : 0;
      const actionsW = actions ? Math.max(actions.scrollWidth, actions.getBoundingClientRect().width) : 0;
      minWideTopbarWidth = Math.ceil(brandW + actionsW + 56);
    }

    const shouldCompact = window.innerWidth < minWideTopbarWidth;
    topbar.classList.toggle('is-compact-nav', shouldCompact);
    if (!shouldCompact) {
      closeTopbarMenu();
    }
  }

  function scheduleTopbarModeUpdate() {
    if (topbarResizeRaf) cancelAnimationFrame(topbarResizeRaf);
    topbarResizeRaf = requestAnimationFrame(() => {
      topbarResizeRaf = 0;
      updateTopbarMode();
    });
  }

  function switchApp(appId) {
    const app = APPS.find((a) => a.id === appId) || APPS[0];
    if (!app) return;

    closeModal('roster-modal');
    closeModal('school-pool-modal');

    activeAppId = app.id;
    persistLastAppId(app.id);

    minWideTopbarWidth = 0;
    scheduleTopbarModeUpdate();
    const stage = document.getElementById('cebirci-stage');
    if (!stage) return;

    const wasCached = frames.has(app.id);
    if (!wasCached) {
      const iframe = document.createElement('iframe');
      iframe.className = 'app-frame';
      iframe.dataset.appId = app.id;
      iframe.src = app.file;
      iframe.title = app.name;
      stage.appendChild(iframe);
      frames.set(app.id, iframe);
    }

    frames.forEach((iframe, id) => {
      iframe.classList.toggle('active', id === app.id);
    });
  }

  function destroyAllFrames() {
    frames.forEach((iframe) => {
      try {
        iframe.src = 'about:blank';
        iframe.remove();
      } catch (_) {}
    });
    frames.clear();
  }

  function reloadAllFrames() {
    const current = activeAppId || (APPS[0] && APPS[0].id);
    destroyAllFrames();
    if (current) switchApp(current);
  }

  // --- MODAL YÖNETİMİ ---
  function setRosterOpenState(isOpen) {
    document.getElementById('btn-open-roster')?.classList.toggle('is-open', Boolean(isOpen));
    document.getElementById('dd-btn-roster')?.classList.toggle('active', Boolean(isOpen));
  }

  function setSchoolPoolOpenState(isOpen) {
    document.getElementById('btn-open-school-pool')?.classList.toggle('is-open', Boolean(isOpen));
    document.getElementById('dd-btn-school-pool')?.classList.toggle('active', Boolean(isOpen));
  }

  function openModal(id) {
    closeTopbarMenu();
    const el = document.getElementById(id);
    if (el) el.hidden = false;
    if (id === 'roster-modal') setRosterOpenState(true);
    if (id === 'school-pool-modal') setSchoolPoolOpenState(true);
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
    if (id === 'roster-modal') setRosterOpenState(false);
    if (id === 'school-pool-modal') setSchoolPoolOpenState(false);
  }

  function broadcastRosterUpdate(excludeSource) {
    frames.forEach((iframe) => {
      try {
        if (iframe.contentWindow && iframe.contentWindow !== excludeSource) {
          iframe.contentWindow.postMessage({ type: 'cebirci-roster-updated' }, '*');
        }
      } catch (_) {}
    });
  }

  function broadcastSchoolPoolUpdate(excludeSource) {
    frames.forEach((iframe) => {
      try {
        if (iframe.contentWindow && iframe.contentWindow !== excludeSource) {
          iframe.contentWindow.postMessage({ type: 'cebirci-school-pool-updated' }, '*');
        }
      } catch (_) {}
    });
  }

  function updateSchoolPoolBadges() {
    const poolApi = window.CebirciSchoolPool;
    if (!poolApi) return;
    const stats = poolApi.getStats();
    const count = stats.totalCount || 0;
    const topBadge = document.getElementById('school-pool-count-badge');
    const ddBadge = document.getElementById('dd-school-pool-badge');
    if (topBadge) {
      topBadge.textContent = String(count);
      topBadge.hidden = count === 0;
    }
    if (ddBadge) {
      ddBadge.textContent = String(count);
      ddBadge.hidden = count === 0;
    }
    minWideTopbarWidth = 0;
    scheduleTopbarModeUpdate();
  }

  function updateRosterBadges() {
    const rosterApi = window.CebirciRoster;
    if (!rosterApi) return;
    const stats = rosterApi.getStats();
    const count = stats.studentCount || 0;
    const topBadge = document.getElementById('roster-count-badge');
    const ddBadge = document.getElementById('dd-roster-badge');
    if (topBadge) {
      topBadge.textContent = String(count);
      topBadge.hidden = count === 0;
    }
    if (ddBadge) {
      ddBadge.textContent = String(count);
      ddBadge.hidden = count === 0;
    }
    notifyHomeStateChanged();
  }

  let renamingRosterClassOldName = null;

  function promptRenameClass(oldName) {
    const rosterApi = window.CebirciRoster;
    if (!rosterApi || !oldName) return;
    renamingRosterClassOldName = oldName;
    const inputEl = document.getElementById('roster-rename-class-input');
    const subEl = document.getElementById('roster-rename-class-sub');
    if (subEl) subEl.textContent = `"${oldName}" şubesi için yeni ad girin (örn. 9/B).`;
    if (inputEl) inputEl.value = oldName;
    openModal('roster-rename-class-modal');
    setTimeout(() => {
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
      }
    }, 30);
  }

  function submitRenameClass() {
    const rosterApi = window.CebirciRoster;
    const oldName = renamingRosterClassOldName;
    if (!rosterApi || !oldName) return;
    const inputEl = document.getElementById('roster-rename-class-input');
    const rawNew = inputEl ? inputEl.value.trim() : '';
    if (!rawNew) {
      alert('Lütfen geçerli bir şube adı girin.');
      inputEl?.focus();
      return;
    }
    let res = rosterApi.renameClass(oldName, rawNew);
    if (!res.ok && res.exists) {
      if (!confirm(`${res.className} şubesi zaten var. ${oldName} öğrencileri bu şubede birleştirilsin mi?`)) {
        return;
      }
      res = rosterApi.renameClass(oldName, rawNew, { mergeIfExists: true });
    }
    if (!res.ok) {
      alert(res.error || 'Şube adı değiştirilemedi.');
      return;
    }
    closeModal('roster-rename-class-modal');
    renamingRosterClassOldName = null;
    if (activeRosterDetailClass === oldName) {
      activeRosterDetailClass = res.className;
    }
    updateRosterBadges();
    refreshRosterModal();
    broadcastRosterUpdate();
    showToast(res.merged ? `${oldName} şubesi ${res.className} ile birleştirildi.` : `Şube adı ${res.className} olarak güncellendi.`);
  }

  function renderRosterDetailView(roster) {
    const rosterApi = window.CebirciRoster;
    const clsName = activeRosterDetailClass;
    const clsObj = roster && roster.classes && roster.classes[clsName];
    if (!rosterApi || !clsObj) return;

    const students = Array.isArray(clsObj.students) ? clsObj.students : [];
    const kCount = students.filter((s) => s.gender === 'K').length;
    const eCount = students.filter((s) => s.gender === 'E').length;
    const genderText = (kCount || eCount) ? ` · ${kCount} Kız · ${eCount} Erkek` : '';

    const titleEl = document.getElementById('roster-detail-title');
    const subEl = document.getElementById('roster-detail-sub');
    if (titleEl) titleEl.textContent = clsName;
    if (subEl) subEl.textContent = `${students.length} öğrenci${genderText}`;

    const tbody = document.getElementById('roster-student-tbody');
    if (!tbody) return;

    const q = rosterSearchQuery.trim().toLocaleLowerCase('tr-TR');
    const filtered = q
      ? students.filter((s) => {
          const noStr = String(s.no || '').toLocaleLowerCase('tr-TR');
          const nameStr = String(s.fullName || `${s.name || ''} ${s.surname || ''}`).toLocaleLowerCase('tr-TR');
          return noStr.includes(q) || nameStr.includes(q);
        })
      : students;

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748b;">${
        students.length === 0
          ? 'Bu şubede henüz öğrenci yok. Yukarıdaki "+ Öğrenci Ekle" butonuyla ekleyebilirsiniz.'
          : 'Aramaya uygun öğrenci bulunamadı.'
      }</td></tr>`;
      return;
    }

    const allClassNames = rosterApi.sortClassNames(Object.keys(roster.classes || {}));
    tbody.innerHTML = '';

    filtered.forEach((st, idx) => {
      const tr = document.createElement('tr');
      const fullName = st.fullName || `${st.name || ''} ${st.surname || ''}`.trim();
      const isEditing = editingRosterStudentNo === st.no;
      const isMoving = movingRosterStudentNo === st.no;

      if (isEditing) {
        tr.className = 'is-editing-row';
        tr.innerHTML = `
          <td>${idx + 1}</td>
          <td><input type="text" class="roster-inline-input" data-field="no"></td>
          <td><input type="text" class="roster-inline-input" data-field="fullName"></td>
          <td>
            <select class="roster-inline-input" data-field="gender">
              <option value="">-</option>
              <option value="K">K</option>
              <option value="E">E</option>
            </select>
          </td>
          <td>
            <div class="roster-row-actions">
              <button type="button" class="mini-btn mini-btn-primary" data-act="save">Kaydet</button>
              <button type="button" class="mini-btn" data-act="cancel">İptal</button>
            </div>
          </td>
        `;
        const noInput = tr.querySelector('[data-field="no"]');
        const nameInput = tr.querySelector('[data-field="fullName"]');
        const genSelect = tr.querySelector('[data-field="gender"]');
        noInput.value = st.no || '';
        nameInput.value = fullName;
        genSelect.value = st.gender || '';

        const saveEdit = () => {
          const res = rosterApi.updateStudent(clsName, st.no, {
            no: noInput.value,
            fullName: nameInput.value,
            gender: genSelect.value
          });
          if (!res.ok) {
            alert(res.error || 'Öğrenci güncellenemedi.');
            return;
          }
          editingRosterStudentNo = null;
          updateRosterBadges();
          refreshRosterModal();
          broadcastRosterUpdate();
          showToast('Öğrenci bilgileri güncellendi.');
        };

        tr.querySelector('[data-act="save"]').addEventListener('click', saveEdit);
        tr.querySelector('[data-act="cancel"]').addEventListener('click', () => {
          editingRosterStudentNo = null;
          refreshRosterModal();
        });
        nameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') saveEdit();
          else if (e.key === 'Escape') {
            editingRosterStudentNo = null;
            refreshRosterModal();
          }
        });
        tbody.appendChild(tr);
        return;
      }

      const genderPillClass = st.gender === 'K' ? 'is-k' : (st.gender === 'E' ? 'is-e' : '');
      const genderLabel = st.gender === 'K' ? 'Kız' : (st.gender === 'E' ? 'Erkek' : '-');

      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td data-col="no"></td>
        <td data-col="name"></td>
        <td><span class="roster-gender-pill ${genderPillClass}">${genderLabel}</span></td>
        <td>
          <div class="roster-row-actions">
            <button type="button" class="mini-btn" data-act="edit">Düzenle</button>
            <button type="button" class="mini-btn" data-act="move">Şube Değiştir</button>
            <button type="button" class="mini-btn mini-btn-danger" data-act="del">Sil</button>
          </div>
          <div class="roster-move-box" hidden></div>
        </td>
      `;
      tr.querySelector('[data-col="no"]').textContent = st.no || '';
      tr.querySelector('[data-col="name"]').textContent = fullName;

      tr.querySelector('[data-act="edit"]').addEventListener('click', () => {
        movingRosterStudentNo = null;
        editingRosterStudentNo = st.no;
        refreshRosterModal();
      });

      tr.querySelector('[data-act="del"]').addEventListener('click', () => {
        if (!confirm(`${fullName} (${st.no}) ${clsName} şubesinden silinsin mi?`)) return;
        const res = rosterApi.deleteStudent(clsName, st.no);
        if (!res.ok) {
          alert(res.error || 'Öğrenci silinemedi.');
          return;
        }
        updateRosterBadges();
        refreshRosterModal();
        broadcastRosterUpdate();
        showToast('Öğrenci havuzdan silindi.');
      });

      const moveBtn = tr.querySelector('[data-act="move"]');
      const moveBox = tr.querySelector('.roster-move-box');
      if (isMoving && moveBox) {
        moveBox.hidden = false;
        const otherClasses = allClassNames.filter((c) => c !== clsName);
        moveBox.innerHTML = `
          <select class="roster-inline-input" style="width:auto; min-width:95px;" data-move="sel"></select>
          <input type="text" class="roster-inline-input" style="width:90px;" placeholder="Yeni şube" data-move="custom" hidden>
          <button type="button" class="mini-btn mini-btn-primary" data-move="ok">Taşı</button>
        `;
        const sel = moveBox.querySelector('[data-move="sel"]');
        const customInp = moveBox.querySelector('[data-move="custom"]');
        otherClasses.forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c;
          opt.textContent = c;
          sel.appendChild(opt);
        });
        const newOpt = document.createElement('option');
        newOpt.value = '__NEW__';
        newOpt.textContent = '+ Yeni Şube...';
        sel.appendChild(newOpt);
        if (otherClasses.length === 0) {
          sel.value = '__NEW__';
          customInp.hidden = false;
        }
        sel.addEventListener('change', () => {
          customInp.hidden = sel.value !== '__NEW__';
          if (!customInp.hidden) customInp.focus();
        });
        moveBox.querySelector('[data-move="ok"]').addEventListener('click', () => {
          const target = sel.value === '__NEW__' ? customInp.value : sel.value;
          const res = rosterApi.moveStudent(clsName, st.no, target);
          if (!res.ok) {
            alert(res.error || 'Öğrenci taşınamadı.');
            return;
          }
          movingRosterStudentNo = null;
          updateRosterBadges();
          refreshRosterModal();
          broadcastRosterUpdate();
          showToast(`${fullName} → ${res.className} şubesine taşındı.`);
        });
      }

      moveBtn.addEventListener('click', () => {
        editingRosterStudentNo = null;
        movingRosterStudentNo = movingRosterStudentNo === st.no ? null : st.no;
        refreshRosterModal();
      });

      tbody.appendChild(tr);
    });
  }

  function refreshRosterModal() {
    const rosterApi = window.CebirciRoster;
    if (!rosterApi) return;
    const roster = rosterApi.load();
    const stats = rosterApi.getStats();

    const cEl = document.getElementById('roster-stat-classes');
    const sEl = document.getElementById('roster-stat-students');
    const gEl = document.getElementById('roster-stat-gender');
    if (cEl) cEl.textContent = String(stats.classCount);
    if (sEl) sEl.textContent = String(stats.studentCount);
    if (gEl) gEl.textContent = `${stats.femaleCount} / ${stats.maleCount}`;

    const overviewEl = document.getElementById('roster-overview-view');
    const detailEl = document.getElementById('roster-detail-view');

    if (activeRosterDetailClass && roster.classes && roster.classes[activeRosterDetailClass]) {
      if (overviewEl) overviewEl.hidden = true;
      if (detailEl) detailEl.hidden = false;
      renderRosterDetailView(roster);
      return;
    }

    activeRosterDetailClass = null;
    editingRosterStudentNo = null;
    movingRosterStudentNo = null;
    if (overviewEl) overviewEl.hidden = false;
    if (detailEl) detailEl.hidden = true;

    const listEl = document.getElementById('roster-class-list');
    if (!listEl) return;

    if (stats.classNames.length === 0) {
      listEl.innerHTML = '<div class="history-empty">Henüz öğrenci havuzu boş.</div>';
      return;
    }

    listEl.innerHTML = '';
    const groups = rosterApi.groupClassesByGrade(stats.classNames);
    groups.forEach((grp) => {
      const groupStudentCount = grp.classes.reduce(
        (sum, c) => sum + ((roster.classes[c]?.students || []).length),
        0
      );
      const groupWrap = document.createElement('div');
      groupWrap.className = 'roster-grade-group';
      groupWrap.innerHTML = `
        <div class="roster-grade-header">
          <span class="roster-grade-title"></span>
          <span class="roster-grade-meta"></span>
        </div>
        <div class="roster-class-grid"></div>
      `;
      groupWrap.querySelector('.roster-grade-title').textContent = grp.label;
      groupWrap.querySelector('.roster-grade-meta').textContent = `${grp.classes.length} şube · ${groupStudentCount} öğrenci`;

      const subGrid = groupWrap.querySelector('.roster-class-grid');
      grp.classes.forEach((clsName) => {
        const students = roster.classes[clsName]?.students || [];
        const kCount = students.filter((s) => s.gender === 'K').length;
        const eCount = students.filter((s) => s.gender === 'E').length;
        const missingGender = students.filter((s) => s.gender !== 'K' && s.gender !== 'E').length;
        const genderInfo = (kCount || eCount) ? ` · ${kCount} Kız / ${eCount} Erkek` : '';
        const missingInfo = missingGender > 0 ? ` · ⚠ ${missingGender} cinsiyet eksik` : '';

        const chip = document.createElement('div');
        chip.className = 'roster-class-chip';
        chip.title = `${clsName} öğrenci listesini aç`;
        chip.innerHTML = `
          <div class="roster-class-meta">
            <span class="roster-class-name"></span>
            <span class="roster-class-sub"></span>
          </div>
        `;
        chip.querySelector('.roster-class-name').textContent = clsName;
        chip.querySelector('.roster-class-sub').textContent = `${students.length} öğrenci${genderInfo}${missingInfo}`;

        chip.addEventListener('click', () => {
          activeRosterDetailClass = clsName;
          editingRosterStudentNo = null;
          movingRosterStudentNo = null;
          rosterSearchQuery = '';
          const searchEl = document.getElementById('roster-student-search');
          if (searchEl) searchEl.value = '';
          const addForm = document.getElementById('roster-add-form');
          if (addForm) addForm.hidden = true;
          refreshRosterModal();
        });

        subGrid.appendChild(chip);
      });

      listEl.appendChild(groupWrap);
    });
  }

  // --- BİRLEŞİK YEDEKLEME ---
  async function refreshBackupModal() {
    const engine = window.CebirciBackupEngine;
    if (!engine) return;

    try {
      const stats = await engine.getLiveStats();
      const sKelebek = document.getElementById('stat-kelebek');
      if (sKelebek) sKelebek.textContent = `${stats.kelebek.students} öğrenci · ${stats.kelebek.sessions} sınav`;
      const sRoster = document.getElementById('stat-roster');
      if (sRoster) sRoster.textContent = `${stats.roster.classes} şube · ${stats.roster.students} öğrenci`;
      const sPool = document.getElementById('stat-school-pool');
      if (sPool && stats.schoolPool) {
        sPool.textContent = `${stats.schoolPool.courses} ders · ${stats.schoolPool.teachers} öğretmen`;
      }
    } catch (_) {}

    const listEl = document.getElementById('unified-history-list');
    if (!listEl) return;
    try {
      const items = await engine.listHistorySnapshots();
      if (!items.length) {
        listEl.innerHTML = '<div class="history-empty">Henüz yedek alınmadı.</div>';
        return;
      }
      listEl.innerHTML = '';
      items.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'history-row';

        const dt = new Date(item.createdAt || item.id).toLocaleString('tr-TR');
        const sizeKb = Math.max(1, Math.round((item.sizeBytes || 0) / 1024));
        const sum = item.summary || {};
        const desc = `Kelebek: ${sum.kelebek?.students || 0} öğrenci · ${sum.kelebek?.sessions || 0} sınav (${sizeKb} KB)`;

        row.innerHTML = `
          <div class="history-meta">
            <div class="history-date">${dt}</div>
            <div class="history-desc">${desc}</div>
          </div>
          <div class="history-btns">
            <button type="button" class="mini-btn mini-btn-primary">Geri Yükle</button>
            <button type="button" class="mini-btn mini-btn-danger">Sil</button>
          </div>
        `;
        const [restoreBtn, deleteBtn] = row.querySelectorAll('button');
        restoreBtn.addEventListener('click', () => restoreRecentBackup(item.id));
        deleteBtn.addEventListener('click', () => deleteRecentBackup(item.id));

        listEl.appendChild(row);
      });
    } catch (err) {
      listEl.innerHTML = '<div class="history-empty">Yedek geçmişi okunamadı.</div>';
    }
  }

  async function restoreRecentBackup(id) {
    if (!confirm('Bu yedek geri yüklenecek ve mevcut Kelebek ile Öğrenci Havuzu verilerinin üzerine yazılacak. Devam edilsin mi?')) {
      return false;
    }

    const engine = window.CebirciBackupEngine;
    if (!engine) {
      alert('Yedekleme motoru kullanılamıyor.');
      return false;
    }

    try {
      const full = await engine.getHistorySnapshot(id);
      if (!full || !full.payload) throw new Error('Yedek verisi bulunamadı.');
      await engine.restoreUnifiedPayload(full.payload, {
        onBeforeRestore: () => destroyAllFrames()
      });
      closeModal('backup-modal');
      reloadAllFrames();
      updateRosterBadges();
      updateSchoolPoolBadges();
      showToast('Yedek başarıyla geri yüklendi.');
      return true;
    } catch (err) {
      if (frames.size === 0) reloadAllFrames();
      alert('Geri yükleme hatası: ' + (err.message || err));
      return false;
    }
  }

  async function deleteRecentBackup(id) {
    if (!confirm('Bu yedek geçmişten silinsin mi?')) return false;

    const engine = window.CebirciBackupEngine;
    if (!engine) {
      alert('Yedekleme motoru kullanılamıyor.');
      return false;
    }

    try {
      await engine.deleteHistorySnapshot(id);
      await refreshBackupModal();
      return true;
    } catch (err) {
      alert('Yedek silinemedi: ' + (err.message || err));
      return false;
    }
  }

  function notifyHomeBackupHistoryChanged() {}

  function notifyHomeStateChanged() {}

  async function openBackupModal() {
    openModal('backup-modal');
    await refreshBackupModal();
    updateRosterBadges();
    updateSchoolPoolBadges();
  }

  function openRosterModal() {
    const modal = document.getElementById('roster-modal');
    if (modal && !modal.hidden) {
      closeModal('roster-modal');
      return;
    }
    closeModal('school-pool-modal');
    activeRosterDetailClass = null;
    editingRosterStudentNo = null;
    movingRosterStudentNo = null;
    rosterSearchQuery = '';
    const addForm = document.getElementById('roster-add-form');
    if (addForm) addForm.hidden = true;
    openModal('roster-modal');
    updateRosterBadges();
    refreshRosterModal();
  }

  // --- DERS VE ÖĞRETMEN HAVUZU ---
  function setSchoolPoolTab(tab) {
    activePoolTab = tab === 'teachers' ? 'teachers' : 'courses';
    const isCourses = activePoolTab === 'courses';
    const btnC = document.getElementById('btn-pool-tab-courses');
    const btnT = document.getElementById('btn-pool-tab-teachers');
    const panC = document.getElementById('pool-panel-courses');
    const panT = document.getElementById('pool-panel-teachers');
    if (btnC) {
      btnC.classList.toggle('is-active', isCourses);
      btnC.setAttribute('aria-selected', String(isCourses));
    }
    if (btnT) {
      btnT.classList.toggle('is-active', !isCourses);
      btnT.setAttribute('aria-selected', String(!isCourses));
    }
    if (panC) panC.hidden = !isCourses;
    if (panT) panT.hidden = isCourses;
  }

  function openSchoolPoolModal(requestedTab) {
    const modal = document.getElementById('school-pool-modal');
    const hasExplicitTab = requestedTab === 'courses' || requestedTab === 'teachers';
    if (modal && !modal.hidden && !hasExplicitTab) {
      closeModal('school-pool-modal');
      return;
    }
    closeModal('roster-modal');
    if (hasExplicitTab) {
      setSchoolPoolTab(requestedTab);
    } else {
      setSchoolPoolTab(activePoolTab);
    }
    editingPoolTeacherName = null;
    openModal('school-pool-modal');
    updateSchoolPoolBadges();
    refreshSchoolPoolModal();
  }

  function renderPoolPresetButtons() {
    const poolApi = window.CebirciSchoolPool;
    const container = document.getElementById('pool-meb-preset-buttons');
    if (!poolApi || !container) return;
    container.innerHTML = '';
    poolApi.MEB_PRESETS.forEach((preset) => {
      const total = preset.groups.reduce((sum, g) => sum + g.courses.length, 0);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pool-preset-card';
      btn.innerHTML = `
        <span class="pool-preset-card-badge"></span>
        <span class="pool-preset-card-title"></span>
        <span class="pool-preset-card-count"></span>
      `;
      btn.querySelector('.pool-preset-card-badge').textContent = preset.badge;
      btn.querySelector('.pool-preset-card-title').textContent = preset.shortTitle;
      btn.querySelector('.pool-preset-card-count').textContent = `${total} ders`;
      btn.addEventListener('click', () => openMebPresetModal(preset.id));
      container.appendChild(btn);
    });
  }

  function getPresetCourseKey(groupIdx, courseIdx) {
    return `${groupIdx}:${courseIdx}`;
  }

  function openMebPresetModal(presetId) {
    const poolApi = window.CebirciSchoolPool;
    if (!poolApi) return;
    const preset = poolApi.MEB_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    activeMebPresetId = preset.id;
    mebPresetSearch = '';
    const searchEl = document.getElementById('pool-meb-preset-search');
    if (searchEl) searchEl.value = '';

    const titleEl = document.getElementById('pool-meb-preset-title');
    const subEl = document.getElementById('pool-meb-preset-sub');
    if (titleEl) titleEl.textContent = preset.title;
    if (subEl) subEl.textContent = preset.description;

    const existingKeys = new Set(poolApi.load().courses.map((c) => poolApi.normalizeKey(c.name)));
    mebPresetSelectedKeys = new Set();
    // Zorunlu paketlerde tüm yeni dersleri varsayılan seçili getir; seçmeli paketlerde kullanıcı seçsin (veya Tümünü Seç'e bassın)
    const preselectNew = !preset.id.includes('secmeli');
    preset.groups.forEach((grp, gi) => {
      grp.courses.forEach((c, ci) => {
        if (preselectNew && !existingKeys.has(poolApi.normalizeKey(c.name))) {
          mebPresetSelectedKeys.add(getPresetCourseKey(gi, ci));
        }
      });
    });

    renderMebPresetModalBody();
    openModal('pool-meb-preset-modal');
  }

  function renderMebPresetModalBody() {
    const poolApi = window.CebirciSchoolPool;
    const bodyEl = document.getElementById('pool-meb-preset-body');
    const sumEl = document.getElementById('pool-meb-preset-summary');
    const applyBtn = document.getElementById('btn-pool-preset-apply');
    if (!poolApi || !bodyEl) return;

    const preset = poolApi.MEB_PRESETS.find((p) => p.id === activeMebPresetId);
    if (!preset) return;

    const existingKeys = new Set(poolApi.load().courses.map((c) => poolApi.normalizeKey(c.name)));
    const q = mebPresetSearch.trim().toLocaleLowerCase('tr-TR');
    bodyEl.innerHTML = '';

    let visibleCount = 0;
    preset.groups.forEach((grp, gi) => {
      const matched = grp.courses
        .map((c, ci) => ({ course: c, ci }))
        .filter(({ course }) => !q || course.name.toLocaleLowerCase('tr-TR').includes(q));
      if (!matched.length) return;
      visibleCount += matched.length;

      const groupDiv = document.createElement('div');
      const titleDiv = document.createElement('div');
      titleDiv.className = 'pool-preset-group-title';
      titleDiv.textContent = `${grp.name} (${matched.length})`;
      groupDiv.appendChild(titleDiv);

      const grid = document.createElement('div');
      grid.className = 'pool-preset-items-grid';

      matched.forEach(({ course, ci }) => {
        const key = getPresetCourseKey(gi, ci);
        const alreadyExists = existingKeys.has(poolApi.normalizeKey(course.name));
        const checked = mebPresetSelectedKeys.has(key);

        const label = document.createElement('label');
        label.className = `pool-preset-item${alreadyExists ? ' is-existing' : ''}`;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = checked;
        cb.addEventListener('change', () => {
          if (cb.checked) mebPresetSelectedKeys.add(key);
          else mebPresetSelectedKeys.delete(key);
          updateMebPresetSummary();
        });

        const meta = document.createElement('div');
        meta.className = 'pool-preset-item-meta';
        const nm = document.createElement('span');
        nm.className = 'pool-preset-item-name';
        nm.textContent = course.name;
        const gr = document.createElement('span');
        gr.className = 'pool-preset-item-grades';
        gr.textContent = course.grades.length ? `${course.grades.join(', ')}. Sınıf` : 'Tüm Sınıflar';
        meta.append(nm, gr);

        label.append(cb, meta);
        if (alreadyExists) {
          const tag = document.createElement('span');
          tag.className = 'pool-preset-existing-tag';
          tag.textContent = 'Havuzda';
          label.appendChild(tag);
        }
        grid.appendChild(label);
      });

      groupDiv.appendChild(grid);
      bodyEl.appendChild(groupDiv);
    });

    if (visibleCount === 0) {
      bodyEl.innerHTML = '<div class="history-empty">Aramaya uygun ders bulunamadı.</div>';
    }
    updateMebPresetSummary();

    function updateMebPresetSummary() {
      const cnt = mebPresetSelectedKeys.size;
      if (sumEl) sumEl.textContent = `${cnt} ders seçili`;
      if (applyBtn) {
        applyBtn.textContent = cnt > 0 ? `Seçilenleri Havuza Ekle (${cnt})` : 'Seçilenleri Havuza Ekle';
        applyBtn.disabled = cnt === 0;
      }
    }
  }

  function getAvailableGradeListForPool() {
    const poolApi = window.CebirciSchoolPool;
    const base = ['5', '6', '7', '8', '9', '10', '11', '12'];
    if (!poolApi) return base;
    const known = poolApi.getKnownGradesFromApp();
    return poolApi.sortGradeList([...base, ...known]);
  }

  function renderPoolCourseGradeFilters(pool) {
    const wrap = document.getElementById('pool-course-grade-filters');
    if (!wrap) return;
    const gradesInPool = new Set();
    (pool.courses || []).forEach((c) => {
      (c.grades || []).forEach((g) => gradesInPool.add(String(g)));
    });
    const sortedGrades = window.CebirciSchoolPool.sortGradeList(Array.from(gradesInPool));
    const chips = [{ key: 'ALL', label: 'Tümü' }, { key: 'ANY', label: 'Tüm Sınıflar' }];
    sortedGrades.forEach((g) => chips.push({ key: g, label: `${g}. Sınıf` }));

    if (!chips.some((c) => c.key === poolCourseGradeFilter)) {
      poolCourseGradeFilter = 'ALL';
    }

    wrap.innerHTML = '';
    chips.forEach((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pool-filter-chip${poolCourseGradeFilter === ch.key ? ' is-active' : ''}`;
      btn.textContent = ch.label;
      btn.addEventListener('click', () => {
        poolCourseGradeFilter = ch.key;
        refreshSchoolPoolModal();
      });
      wrap.appendChild(btn);
    });
  }

  function renderPoolCourses(pool) {
    const poolApi = window.CebirciSchoolPool;
    const listEl = document.getElementById('pool-course-list');
    if (!poolApi || !listEl) return;

    renderPoolCourseGradeFilters(pool);

    const q = poolCourseSearch.trim().toLocaleLowerCase('tr-TR');
    const filtered = (pool.courses || []).filter((c) => {
      if (q && !c.name.toLocaleLowerCase('tr-TR').includes(q)) return false;
      if (poolCourseGradeFilter === 'ANY') {
        return (!c.grades || c.grades.length === 0) && (!c.classes || c.classes.length === 0);
      }
      if (poolCourseGradeFilter !== 'ALL') {
        const hasAll = (!c.grades || c.grades.length === 0) && (!c.classes || c.classes.length === 0);
        return hasAll || (c.grades || []).includes(poolCourseGradeFilter);
      }
      return true;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="history-empty">${
        (pool.courses || []).length === 0
          ? 'Henüz ders havuzu boş. Yukarıdaki hazır MEB paketlerinden seçebilir veya ders ekleyebilirsiniz.'
          : 'Arama veya filtreye uygun ders bulunamadı.'
      }</div>`;
      return;
    }

    const gradeButtons = poolApi.getKnownGradesFromApp();
    listEl.innerHTML = '';

    filtered.forEach((course) => {
      const isAll = course.grades.length === 0 && course.classes.length === 0;
      const card = document.createElement('div');
      card.className = 'pool-course-card';

      const mainDiv = document.createElement('div');
      mainDiv.className = 'pool-course-main';

      const nameEl = document.createElement('div');
      nameEl.className = 'pool-course-name';
      nameEl.textContent = course.name;

      const scopeRow = document.createElement('div');
      scopeRow.className = 'pool-course-scope-row';
      if (isAll) {
        const b = document.createElement('span');
        b.className = 'pool-scope-badge is-all';
        b.textContent = 'Tüm Sınıflar';
        scopeRow.appendChild(b);
      } else {
        if (course.grades.length > 0) {
          const b = document.createElement('span');
          b.className = 'pool-scope-badge';
          b.textContent = `${course.grades.join(', ')}. Sınıf`;
          scopeRow.appendChild(b);
        }
        if (course.classes.length > 0) {
          const b = document.createElement('span');
          b.className = 'pool-scope-badge is-class';
          b.textContent = `Şube: ${course.classes.join(', ')}`;
          scopeRow.appendChild(b);
        }
      }
      mainDiv.append(nameEl, scopeRow);

      const gradesWrap = document.createElement('div');
      gradesWrap.className = 'pool-course-grades-inline';

      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = `pool-grade-pill is-all-btn${isAll ? ' is-on' : ''}`;
      allBtn.title = 'Tüm sınıflarda geçerli yap';
      allBtn.textContent = 'Tümü';
      allBtn.addEventListener('click', () => {
        poolApi.updateCourse(course.name, { name: course.name, grades: [], classes: [] });
        updateSchoolPoolBadges();
        refreshSchoolPoolModal();
        broadcastSchoolPoolUpdate();
      });
      gradesWrap.appendChild(allBtn);

      const displayGrades = poolApi.sortGradeList([...gradeButtons, ...course.grades]);
      displayGrades.forEach((g) => {
        const on = course.grades.includes(g);
        const gb = document.createElement('button');
        gb.type = 'button';
        gb.className = `pool-grade-pill${on ? ' is-on' : ''}`;
        gb.title = `${g}. sınıf kapsamını aç/kapat`;
        gb.textContent = g;
        gb.addEventListener('click', () => {
          const nextGrades = on
            ? course.grades.filter((x) => x !== g)
            : [...course.grades, g];
          poolApi.updateCourse(course.name, { name: course.name, grades: nextGrades, classes: course.classes });
          updateSchoolPoolBadges();
          refreshSchoolPoolModal();
          broadcastSchoolPoolUpdate();
        });
        gradesWrap.appendChild(gb);
      });

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'pool-course-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = 'Düzenle / Şube';
      editBtn.addEventListener('click', () => openEditCourseModal(course.name));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn mini-btn-danger';
      delBtn.textContent = 'Sil';
      delBtn.addEventListener('click', () => {
        if (!confirm(`"${course.name}" dersi havuzdan silinsin mi?`)) return;
        poolApi.deleteCourse(course.name);
        updateSchoolPoolBadges();
        refreshSchoolPoolModal();
        broadcastSchoolPoolUpdate();
        showToast(`"${course.name}" silindi.`);
      });

      actionsDiv.append(editBtn, delBtn);
      card.append(mainDiv, gradesWrap, actionsDiv);
      listEl.appendChild(card);
    });
  }

  function openEditCourseModal(courseName) {
    const poolApi = window.CebirciSchoolPool;
    if (!poolApi) return;
    const pool = poolApi.load();
    const course = pool.courses.find((c) => poolApi.normalizeKey(c.name) === poolApi.normalizeKey(courseName));
    if (!course) return;

    editingPoolCourseOldName = course.name;
    const nameInput = document.getElementById('pool-edit-course-name');
    const gradesWrap = document.getElementById('pool-edit-course-grades');
    const classesWrap = document.getElementById('pool-edit-course-classes');

    if (nameInput) nameInput.value = course.name;

    const allGrades = poolApi.sortGradeList([...getAvailableGradeListForPool(), ...course.grades]);
    if (gradesWrap) {
      gradesWrap.innerHTML = '';
      allGrades.forEach((g) => {
        const lbl = document.createElement('label');
        lbl.className = 'pool-check-chip';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = g;
        cb.checked = course.grades.includes(g);
        const sp = document.createElement('span');
        sp.textContent = `${g}. Sınıf`;
        lbl.append(cb, sp);
        gradesWrap.appendChild(lbl);
      });
    }

    const knownClasses = poolApi.sortClassList([...poolApi.getKnownClassesFromApp(), ...course.classes]);
    if (classesWrap) {
      classesWrap.innerHTML = '';
      if (knownClasses.length === 0) {
        classesWrap.innerHTML = '<div class="history-empty" style="grid-column:1/-1; padding:10px;">Henüz yüklü şube yok. Öğrenci listesi yüklediğinizde şubeler burada görünür.</div>';
      } else {
        const selectedNorm = new Set(course.classes.map(poolApi.normalizeKey));
        knownClasses.forEach((cls) => {
          const lbl = document.createElement('label');
          lbl.className = 'pool-check-chip';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = cls;
          cb.checked = selectedNorm.has(poolApi.normalizeKey(cls));
          const sp = document.createElement('span');
          sp.textContent = cls;
          lbl.append(cb, sp);
          classesWrap.appendChild(lbl);
        });
      }
    }

    openModal('pool-edit-course-modal');
    setTimeout(() => nameInput?.focus(), 30);
  }

  function renderPoolTeachers(pool) {
    const poolApi = window.CebirciSchoolPool;
    const tbody = document.getElementById('pool-teacher-tbody');
    if (!poolApi || !tbody) return;

    const q = poolTeacherSearch.trim().toLocaleLowerCase('tr-TR');
    const filtered = (pool.teachers || []).filter((t) => {
      if (!q) return true;
      return (
        t.name.toLocaleLowerCase('tr-TR').includes(q) ||
        (t.branch || '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:18px; color:#64748b;">${
        (pool.teachers || []).length === 0
          ? 'Henüz öğretmen listesi boş. Yukarıdan tek tek ekleyebilir, Excel yükleyebilir veya toplu yapıştırabilirsiniz.'
          : 'Aramaya uygun öğretmen bulunamadı.'
      }</td></tr>`;
      return;
    }

    tbody.innerHTML = '';
    filtered.forEach((teacher, idx) => {
      const tr = document.createElement('tr');
      const isEditing = editingPoolTeacherName && poolApi.normalizeKey(editingPoolTeacherName) === poolApi.normalizeKey(teacher.name);

      if (isEditing) {
        tr.className = 'is-editing-row';
        tr.innerHTML = `
          <td>${idx + 1}</td>
          <td><input type="text" class="roster-inline-input" data-field="name" placeholder="Adı Soyadı"></td>
          <td><input type="text" class="roster-inline-input" data-field="branch" placeholder="Branş (isteğe bağlı)"></td>
          <td>
            <div class="roster-row-actions">
              <button type="button" class="mini-btn mini-btn-primary" data-act="save">Kaydet</button>
              <button type="button" class="mini-btn" data-act="cancel">İptal</button>
            </div>
          </td>
        `;
        const nameInp = tr.querySelector('[data-field="name"]');
        const branchInp = tr.querySelector('[data-field="branch"]');
        nameInp.value = teacher.name;
        branchInp.value = teacher.branch || '';

        const doSave = () => {
          const res = poolApi.updateTeacher(teacher.name, nameInp.value, branchInp.value);
          if (!res.ok) {
            alert(res.error || 'Öğretmen güncellenemedi.');
            return;
          }
          editingPoolTeacherName = null;
          updateSchoolPoolBadges();
          refreshSchoolPoolModal();
          broadcastSchoolPoolUpdate();
          showToast('Öğretmen bilgisi güncellendi.');
        };
        tr.querySelector('[data-act="save"]').addEventListener('click', doSave);
        tr.querySelector('[data-act="cancel"]').addEventListener('click', () => {
          editingPoolTeacherName = null;
          refreshSchoolPoolModal();
        });
        [nameInp, branchInp].forEach((inp) => {
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') doSave();
            else if (e.key === 'Escape') {
              editingPoolTeacherName = null;
              refreshSchoolPoolModal();
            }
          });
        });
        tbody.appendChild(tr);
        return;
      }

      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td data-col="name" style="font-weight:600;"></td>
        <td data-col="branch"></td>
        <td>
          <div class="roster-row-actions">
            <button type="button" class="mini-btn" data-act="edit">Düzenle</button>
            <button type="button" class="mini-btn mini-btn-danger" data-act="del">Sil</button>
          </div>
        </td>
      `;
      tr.querySelector('[data-col="name"]').textContent = teacher.name;
      const brCell = tr.querySelector('[data-col="branch"]');
      if (teacher.branch) {
        const pill = document.createElement('span');
        pill.className = 'pool-branch-pill';
        pill.textContent = teacher.branch;
        brCell.appendChild(pill);
      } else {
        brCell.innerHTML = '<span style="color:#94a3b8;">-</span>';
      }

      tr.querySelector('[data-act="edit"]').addEventListener('click', () => {
        editingPoolTeacherName = teacher.name;
        refreshSchoolPoolModal();
      });
      tr.querySelector('[data-act="del"]').addEventListener('click', () => {
        if (!confirm(`"${teacher.name}" öğretmen havuzundan silinsin mi?`)) return;
        poolApi.deleteTeacher(teacher.name);
        updateSchoolPoolBadges();
        refreshSchoolPoolModal();
        broadcastSchoolPoolUpdate();
        showToast('Öğretmen silindi.');
      });

      tbody.appendChild(tr);
    });
  }

  function refreshSchoolPoolModal() {
    const poolApi = window.CebirciSchoolPool;
    if (!poolApi) return;
    const pool = poolApi.load();

    const cCount = pool.courses.length;
    const tCount = pool.teachers.length;
    const sc = document.getElementById('pool-stat-courses');
    const st = document.getElementById('pool-stat-teachers');
    const tc = document.getElementById('pool-tab-courses-count');
    const tt = document.getElementById('pool-tab-teachers-count');
    if (sc) sc.textContent = String(cCount);
    if (st) st.textContent = String(tCount);
    if (tc) tc.textContent = String(cCount);
    if (tt) tt.textContent = String(tCount);

    renderPoolPresetButtons();
    renderPoolCourses(pool);
    renderPoolTeachers(pool);
  }

  function openKvkkModal(requireAck) {
    kvkkRequireAck = Boolean(requireAck);
    const closeBtn = document.getElementById('btn-kvkk-close');
    const ackBtn = document.getElementById('btn-kvkk-ack');
    const wipeBtn = document.getElementById('btn-kvkk-wipe-all');
    if (closeBtn) closeBtn.hidden = kvkkRequireAck;
    if (wipeBtn) wipeBtn.hidden = kvkkRequireAck;
    if (ackBtn) {
      ackBtn.textContent = kvkkRequireAck ? 'Okudum, Anladım ve Devam Et' : 'Kapat';
    }
    openModal('kvkk-modal');
  }

  function acknowledgeKvkk() {
    try {
      localStorage.setItem(KVKK_ACK_KEY, new Date().toISOString());
    } catch (_) {}
    kvkkRequireAck = false;
    const closeBtn = document.getElementById('btn-kvkk-close');
    const wipeBtn = document.getElementById('btn-kvkk-wipe-all');
    if (closeBtn) closeBtn.hidden = false;
    if (wipeBtn) wipeBtn.hidden = false;
    closeModal('kvkk-modal');
  }

  function promptBackupPassword(mode) {
    return new Promise((resolve) => {
      const modal = document.getElementById('backup-password-modal');
      const titleEl = document.getElementById('backup-pw-title');
      const subEl = document.getElementById('backup-pw-sub');
      const inputEl = document.getElementById('backup-pw-input');
      const confirmGroup = document.getElementById('backup-pw-confirm-group');
      const confirmEl = document.getElementById('backup-pw-confirm');
      const errorEl = document.getElementById('backup-pw-error');
      const noteEl = document.getElementById('backup-pw-note');
      const plainBtn = document.getElementById('btn-backup-pw-plain');
      const submitBtn = document.getElementById('btn-backup-pw-submit');
      if (!modal || !inputEl || !submitBtn) {
        resolve({ canceled: true });
        return;
      }

      const isEncrypt = mode === 'encrypt';
      const canCrypto = Boolean(window.CebirciBackupEngine && window.CebirciBackupEngine.hasWebCrypto && window.CebirciBackupEngine.hasWebCrypto());
      if (isEncrypt && !canCrypto) {
        resolve({ canceled: false, encrypted: false, password: '' });
        return;
      }

      if (titleEl) {
        titleEl.textContent = isEncrypt
          ? 'Yedek Dosyasını Şifrele (AES-256)'
          : 'Şifreli Yedek Parolasını Girin';
      }
      if (subEl) {
        subEl.textContent = isEncrypt
          ? 'KVKK m. 12 kapsamında öğrenci verilerini korumak için yedek dosyanıza güçlü bir parola belirleyin.'
          : 'Bu yedek dosyası AES-256 ile şifrelenmiştir. Geri yüklemek için yedeği alırken belirlediğiniz parolayı girin.';
      }
      if (confirmGroup) confirmGroup.hidden = !isEncrypt;
      if (plainBtn) plainBtn.hidden = !isEncrypt;
      if (submitBtn) submitBtn.textContent = isEncrypt ? 'Şifrele ve Kaydet' : 'Şifreyi Çöz ve Geri Yükle';
      if (noteEl) {
        noteEl.textContent = isEncrypt
          ? 'Parolanız hiçbir sunucuya gönderilmez ve kurtarılamaz; lütfen parolanızı güvenli bir yerde saklayınız.'
          : 'Şifre çözme işlemi tamamen bu cihazda yerel olarak yapılır.';
      }

      inputEl.value = '';
      if (confirmEl) confirmEl.value = '';
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      }

      backupPwResolver = { mode, resolve };
      openModal('backup-password-modal');
      setTimeout(() => inputEl.focus(), 40);
    });
  }

  function finishBackupPasswordPrompt(result) {
    const active = backupPwResolver;
    backupPwResolver = null;
    const inputEl = document.getElementById('backup-pw-input');
    const confirmEl = document.getElementById('backup-pw-confirm');
    const errorEl = document.getElementById('backup-pw-error');
    if (inputEl) inputEl.value = '';
    if (confirmEl) confirmEl.value = '';
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
    closeModal('backup-password-modal');
    if (active && typeof active.resolve === 'function') {
      active.resolve(result);
    }
  }

  async function wipeAllLocalData() {
    const first = confirm(
      '⚠️ KVKK VERİ İMHASI\n\nBu cihazdaki TÜM öğrenci listeleri (Ortak Havuz), Kelebek dağıtımları ve son yedek geçmişi KALICI OLARAK SİLİNECEKTİR.\n\nDevam etmek istiyor musunuz?'
    );
    if (!first) return false;
    const second = confirm(
      'Son onay: Silinen veriler geri getirilemez (yalnızca daha önce dışa aktardığınız yedek dosyasından geri yükleyebilirsiniz).\n\nTüm veriler kalıcı olarak silinsin mi?'
    );
    if (!second) return false;

    const engine = window.CebirciBackupEngine;
    if (!engine || typeof engine.wipeAllLocalData !== 'function') {
      alert('Veri temizleme motoru kullanılamıyor.');
      return false;
    }

    try {
      await engine.wipeAllLocalData({
        onBeforeWipe: () => destroyAllFrames()
      });
      try {
        if (window.cebirciHost && typeof window.cebirciHost.wipeGlobalSettings === 'function') {
          await window.cebirciHost.wipeGlobalSettings();
        }
      } catch (_) {}
      try {
        localStorage.setItem(KVKK_ACK_KEY, new Date().toISOString());
      } catch (_) {}

      closeModal('backup-modal');
      closeModal('kvkk-modal');
      closeModal('roster-modal');
      activeRosterDetailClass = null;
      updateRosterBadges();
      switchApp('kelebek');
      showToast('Cihazdaki tüm öğrenci ve uygulama verileri kalıcı olarak silindi.');
      return true;
    } catch (err) {
      alert('Veriler temizlenirken hata oluştu: ' + (err.message || err));
      return false;
    }
  }

  function openUpdateModal() {
    const currentVer = String(window.CEBIRCI_VERSION || '1.0.0');
    const curEl = document.getElementById('upd-current-ver');
    if (curEl) curEl.textContent = `v${currentVer}`;
    if (latestRemoteRelease) {
      renderUpdateModalState(latestRemoteRelease, false);
    } else {
      const remEl = document.getElementById('upd-remote-ver');
      const msgEl = document.getElementById('upd-status-msg');
      const notesEl = document.getElementById('upd-release-notes');
      const dlArea = document.getElementById('upd-download-area');
      if (remEl) remEl.textContent = 'Kontrol edilmedi';
      if (msgEl) {
        msgEl.className = 'upd-status-msg';
        msgEl.textContent = 'Gizlilik gereği arka planda otomatik bağlantı kurulmaz. Yeni sürüm kontrolü için aşağıdaki butona tıklayın.';
      }
      if (notesEl) notesEl.hidden = true;
      if (dlArea) dlArea.innerHTML = '';
    }
    openModal('update-modal');
  }

  function handleTelegramClick(e) {
    closeTopbarMenu();
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const ok = confirm(
      'KVKK Hatırlatması:\n\nCebirci Destek (Telegram) kanalında kesinlikle gerçek öğrenci ad-soyad, okul numarası, e-Okul Excel listesi veya yedek dosyası paylaşmayınız. Yalnızca kişisel verileri gizlenmiş ekran görüntüsü veya örnek veri ile destek isteyiniz.\n\nDestek sayfası açılsın mı?'
    );
    if (!ok) return;
    const url = 'https://t.me/cebirci_destek';
    if (window.cebirciHost && typeof window.cebirciHost.openExternal === 'function') {
      window.cebirciHost.openExternal(url);
    } else if (window.CebirciAndroid && typeof window.CebirciAndroid.openExternal === 'function') {
      window.CebirciAndroid.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async function buildBackupOutputPayload(snapshot) {
    const engine = window.CebirciBackupEngine;
    const pwRes = await promptBackupPassword('encrypt');
    if (!pwRes || pwRes.canceled) {
      return { canceled: true };
    }
    if (pwRes.encrypted) {
      const encryptedObj = await engine.encryptBackupPayload(snapshot, pwRes.password);
      return {
        canceled: false,
        encrypted: true,
        jsonText: JSON.stringify(encryptedObj, null, 2)
      };
    }
    return {
      canceled: false,
      encrypted: false,
      jsonText: JSON.stringify(snapshot, null, 2)
    };
  }

  async function exportUnifiedBackup() {
    const engine = window.CebirciBackupEngine;
    if (!engine) return false;
    try {
      const snapshot = await engine.createUnifiedSnapshot();
      const built = await buildBackupOutputPayload(snapshot);
      if (built.canceled) return false;

      const jsonText = built.jsonText;
      const stamp = new Date().toISOString().slice(0, 10);
      const suffix = built.encrypted ? '_Sifreli' : '';
      const fileName = `Cebirci_Kelebek_Yedek${suffix}_${stamp}.json`;

      if (hasAndroidSaf()) {
        const res = await callAndroidSaf((cbId) =>
          window.CebirciAndroid.saveBackupSaf(cbId, fileName, jsonText)
        );
        if (res && res.canceled) return false;
        if (!res || !res.ok) throw new Error((res && res.error) || 'Dosya kaydedilemedi.');
        await engine.saveHistorySnapshot(snapshot);
        await refreshBackupModal();
        showToast(
          built.encrypted
            ? `AES-256 şifreli yedek kaydedildi: ${res.name || fileName}`
            : `Yedek kaydedildi: ${res.name || fileName}`
        );
        return true;
      }

      if (window.cebirciHost && typeof window.cebirciHost.saveBackupFile === 'function') {
        const res = await window.cebirciHost.saveBackupFile(fileName, jsonText);
        if (res && res.canceled) return false;
        if (!res || !res.ok) throw new Error((res && res.error) || 'Dosya kaydedilemedi.');
      } else {
        const blob = new Blob([jsonText], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }

      await engine.saveHistorySnapshot(snapshot);
      await refreshBackupModal();
      showToast(
        built.encrypted
          ? 'Kelebek ve Öğrenci Havuzu verileri AES-256 parola ile şifrelenerek yedeklendi.'
          : 'Kelebek ve Öğrenci Havuzu verileri tek dosyada yedeklendi.'
      );
      return true;
    } catch (err) {
      alert('Yedekleme hatası: ' + (err.message || err));
      return false;
    }
  }

  async function quickSaveUnifiedBackup() {
    const engine = window.CebirciBackupEngine;
    if (!engine || !window.CebirciAndroid || typeof window.CebirciAndroid.saveFile !== 'function') {
      return false;
    }
    try {
      const snapshot = await engine.createUnifiedSnapshot();
      const built = await buildBackupOutputPayload(snapshot);
      if (built.canceled) return false;

      const jsonText = built.jsonText;
      const stamp = new Date().toISOString().slice(0, 10);
      const suffix = built.encrypted ? '_Sifreli' : '';
      const fileName = `Cebirci_Kelebek_Yedek${suffix}_${stamp}.json`;

      window.CebirciAndroid.saveFile(fileName, 'application/json', utf8ToBase64(jsonText));
      await engine.saveHistorySnapshot(snapshot);
      await refreshBackupModal();
      return true;
    } catch (err) {
      alert('Yedekleme hatası: ' + (err.message || err));
      return false;
    }
  }

  async function handleRestoreJsonText(text) {
    if (!text) return;
    const engine = window.CebirciBackupEngine;
    if (!engine) return;
    try {
      const cleanText = String(text).replace(/^\uFEFF/, '').trim();
      let json;
      try {
        json = JSON.parse(cleanText);
      } catch (_) {
        alert('Seçilen dosya geçerli bir JSON yedeği değil. Lütfen .json uzantılı yedek dosyasını seçin.');
        return;
      }
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        alert('Seçilen dosya geçerli bir JSON yedeği değil. Lütfen .json uzantılı yedek dosyasını seçin.');
        return;
      }

      if (typeof engine.isEncryptedBackup === 'function' && engine.isEncryptedBackup(json)) {
        const pwRes = await promptBackupPassword('decrypt');
        if (!pwRes || pwRes.canceled) return;
        json = await engine.decryptBackupPayload(json, pwRes.password);
      }

      const isUnified =
        json &&
        (json.format === engine.BACKUP_FORMAT || json.format === 'cebirci-ogretmen-unified-backup');
      const msg = isUnified
        ? 'Seçilen yedek mevcut Kelebek ve Öğrenci Havuzu verilerinin üzerine yazılacak. Devam edilsin mi?'
        : 'Seçilen tekil yedek Kelebek verilerini güncelleyecek. Devam edilsin mi?';

      if (!confirm(msg)) return;
      const res = await engine.detectAndImportLegacyBackup(json, {
        onBeforeRestore: () => destroyAllFrames()
      });
      closeModal('backup-modal');
      reloadAllFrames();
      updateRosterBadges();
      updateSchoolPoolBadges();
      showToast(`${res.label} geri yüklendi.`);
    } catch (err) {
      if (frames.size === 0) reloadAllFrames();
      alert('Yedek yüklenemedi: ' + (err.message || err));
    }
  }

  async function handleRestoreFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      await handleRestoreJsonText(text);
    } catch (err) {
      alert('Yedek yüklenemedi: ' + (err.message || err));
    }
  }

  // --- GÜNCELLEME KONTROLÜ ---
  function isNewerVersion(remoteVer, localVer) {
    const toParts = (v) =>
      String(v || '0')
        .replace(/^v/i, '')
        .split('.')
        .map((n) => parseInt(n, 10) || 0);
    const r = toParts(remoteVer);
    const l = toParts(localVer);
    const len = Math.max(r.length, l.length);
    for (let i = 0; i < len; i++) {
      const rv = r[i] || 0;
      const lv = l[i] || 0;
      if (rv > lv) return true;
      if (rv < lv) return false;
    }
    return false;
  }

  async function fetchRemoteVersionJson() {
    for (const baseUrl of UPDATE_URLS) {
      const target = `${baseUrl}?t=${Date.now()}`;
      try {
        if (window.cebirciHost && typeof window.cebirciHost.fetchJson === 'function') {
          const data = await window.cebirciHost.fetchJson(target);
          if (data && data.version) return data;
        } else {
          const res = await fetch(target, { cache: 'no-store' });
          if (!res.ok) continue;
          const data = await res.json();
          if (data && data.version) return data;
        }
      } catch (_) {}
    }
    return null;
  }

  function renderUpdateModalState(data, isManual) {
    const currentVer = String(window.CEBIRCI_VERSION || '1.0.0');
    const curEl = document.getElementById('upd-current-ver');
    const remEl = document.getElementById('upd-remote-ver');
    const msgEl = document.getElementById('upd-status-msg');
    const notesEl = document.getElementById('upd-release-notes');
    const dlArea = document.getElementById('upd-download-area');
    const dot = document.getElementById('update-dot');
    const menuDot = document.getElementById('menu-update-dot');
    const ddDot = document.getElementById('dropdown-update-dot');
    const syncDots = (hasUpdate) => {
      latestUpdateAvailable = Boolean(hasUpdate);
      if (dot) dot.hidden = !hasUpdate;
      if (menuDot) menuDot.hidden = !hasUpdate;
      if (ddDot) ddDot.hidden = !hasUpdate;
      notifyHomeStateChanged();
    };

    if (curEl) curEl.textContent = `v${currentVer}`;
    if (dlArea) dlArea.innerHTML = '';

    if (!data) {
      if (remEl) remEl.textContent = 'Erişilemedi';
      if (msgEl) {
        msgEl.className = 'upd-status-msg is-warn';
        msgEl.textContent = isManual
          ? 'Güncelleme sunucusuna bağlanılamadı. Çevrimdışı modda sorunsuz çalışmaya devam edebilirsiniz.'
          : 'Çevrimdışı mod';
      }
      if (notesEl) notesEl.hidden = true;
      return;
    }

    if (remEl) remEl.textContent = `v${data.version}`;

    if (isNewerVersion(data.version, currentVer)) {
      syncDots(true);
      if (msgEl) {
        msgEl.className = 'upd-status-msg is-update';
        msgEl.textContent = `Yeni sürüm hazır: v${data.version}`;
      }
      if (notesEl) {
        notesEl.textContent = data.message || 'Yeni iyileştirmeler ve hata düzeltmeleri içerir.';
        notesEl.hidden = false;
      }

      const isAndroid = Boolean(window.CebirciAndroid) || /android/i.test(navigator.userAgent || '');
      const isWindows =
        !isAndroid &&
        ((window.cebirciHost && window.cebirciHost.platform === 'win32') ||
          /win/i.test(navigator.platform || ''));

      const url = isAndroid
        ? data.downloadAndroid
        : isWindows
          ? data.downloadWindows
          : data.downloadLinux;
      const label = isAndroid
        ? 'Android APK İndir'
        : isWindows
          ? 'Windows Paketi İndir (.zip)'
          : 'Linux / Pardus İndir (.appimage)';

      if (url && dlArea) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'primary-cta cta-export';
        btn.style.width = '100%';
        btn.textContent = label;
        btn.addEventListener('click', () => {
          if (window.cebirciHost && typeof window.cebirciHost.openExternal === 'function') {
            window.cebirciHost.openExternal(url);
          } else if (window.CebirciAndroid && typeof window.CebirciAndroid.openExternal === 'function') {
            window.CebirciAndroid.openExternal(url);
          } else {
            window.open(url, '_blank', 'noopener');
          }
        });
        dlArea.appendChild(btn);
      }
    } else {
      syncDots(false);
      if (msgEl) {
        msgEl.className = 'upd-status-msg is-ok';
        msgEl.textContent = 'Uygulamanız güncel.';
      }
      if (notesEl) notesEl.hidden = true;
    }
  }

  async function checkUpdates(isManual) {
    const remEl = document.getElementById('upd-remote-ver');
    const msgEl = document.getElementById('upd-status-msg');
    const dlArea = document.getElementById('upd-download-area');
    const notesEl = document.getElementById('upd-notes');

    if (window.cebirciHost && window.cebirciHost.isWindowsStore) {
      if (remEl) remEl.textContent = 'Microsoft Store';
      if (msgEl) {
        msgEl.className = 'upd-status-msg is-ok';
        msgEl.textContent = 'Microsoft Store sürümü: Güncellemeler Microsoft Store üzerinden otomatik yönetilir.';
      }
      if (notesEl) notesEl.hidden = true;
      if (dlArea) {
        dlArea.innerHTML = '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'primary-cta cta-export';
        btn.style.width = '100%';
        btn.textContent = 'Microsoft Store Sayfasını Aç';
        btn.addEventListener('click', () => {
          const storeUrl = 'https://apps.microsoft.com/detail/9NKJV1G9SQHM';
          if (typeof window.cebirciHost.openExternal === 'function') {
            window.cebirciHost.openExternal(storeUrl);
          } else {
            window.open(storeUrl, '_blank', 'noopener');
          }
        });
        dlArea.appendChild(btn);
      }
      return;
    }

    if (window.CebirciAndroid && typeof window.CebirciAndroid.isPlayStoreInstall === 'function' && window.CebirciAndroid.isPlayStoreInstall()) {
      if (remEl) remEl.textContent = 'Google Play';
      if (msgEl) {
        msgEl.className = 'upd-status-msg is-ok';
        msgEl.textContent = 'Google Play sürümü: Güncellemeler Google Play Store üzerinden otomatik yönetilir.';
      }
      if (notesEl) notesEl.hidden = true;
      if (dlArea) {
        dlArea.innerHTML = '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'primary-cta cta-export';
        btn.style.width = '100%';
        btn.textContent = 'Google Play Sayfasını Aç';
        btn.addEventListener('click', () => {
          const playUrl = 'https://play.google.com/store/apps/details?id=com.cebirci.ogretmen';
          if (typeof window.CebirciAndroid.openExternal === 'function') {
            window.CebirciAndroid.openExternal(playUrl);
          } else {
            window.open(playUrl, '_blank', 'noopener');
          }
        });
        dlArea.appendChild(btn);
      }
      return;
    }

    if (remEl) remEl.textContent = 'Kontrol ediliyor...';
    if (msgEl) {
      msgEl.className = 'upd-status-msg';
      msgEl.textContent = 'GitHub sürüm bilgisi kontrol ediliyor...';
    }
    const data = await fetchRemoteVersionJson();
    if (data) latestRemoteRelease = data;
    renderUpdateModalState(data || latestRemoteRelease, isManual);
  }

  function init() {
    const ver = String(window.CEBIRCI_VERSION || '1.0.0');
    document.querySelectorAll('.js-app-version').forEach((el) => {
      el.textContent = `v${ver}`;
    });

    renderDropdownApps();
    const initialId = getAutoStartAppId() || (APPS[0] && APPS[0].id);
    if (initialId) switchApp(initialId);

    updateTopbarMode();
    window.addEventListener('resize', scheduleTopbarModeUpdate);
    if (typeof ResizeObserver === 'function') {
      const topbarEl = document.getElementById('cebirci-topbar');
      if (topbarEl) {
        new ResizeObserver(scheduleTopbarModeUpdate).observe(topbarEl);
      }
    }

    document.getElementById('btn-topbar-menu')?.addEventListener('click', toggleTopbarMenu);
    document.getElementById('topbar-menu-backdrop')?.addEventListener('click', closeTopbarMenu);
    window.addEventListener('message', (event) => {
      const message = event.data;
      if (!Array.from(frames.values()).some((iframe) => iframe.contentWindow === event.source)) return;
      if (event.origin !== window.location.origin) return;
      if (message && message.type === 'cebirci-open-app' && APPS.some((app) => app.id === message.appId)) {
        switchApp(message.appId);
      }
    });

    document.getElementById('btn-home')?.addEventListener('click', () => {
      closeTopbarMenu();
      closeModal('roster-modal');
      closeModal('school-pool-modal');
      closeModal('backup-modal');
      closeModal('update-modal');
      if (!kvkkRequireAck) closeModal('kvkk-modal');
      switchApp((APPS[0] && APPS[0].id) || 'kelebek');
    });
    document.getElementById('btn-open-roster')?.addEventListener('click', openRosterModal);
    document.getElementById('dd-btn-roster')?.addEventListener('click', openRosterModal);
    document.getElementById('btn-open-school-pool')?.addEventListener('click', () => openSchoolPoolModal());
    document.getElementById('dd-btn-school-pool')?.addEventListener('click', () => openSchoolPoolModal());
    document.getElementById('btn-open-backup')?.addEventListener('click', openBackupModal);
    document.getElementById('dd-btn-backup')?.addEventListener('click', openBackupModal);
    document.getElementById('btn-open-kvkk')?.addEventListener('click', () => openKvkkModal(false));
    document.getElementById('dd-btn-kvkk')?.addEventListener('click', () => openKvkkModal(false));
    document.getElementById('btn-open-update')?.addEventListener('click', openUpdateModal);
    document.getElementById('dd-btn-update')?.addEventListener('click', openUpdateModal);
    document.getElementById('btn-telegram-support')?.addEventListener('click', handleTelegramClick);
    document.getElementById('dd-btn-telegram')?.addEventListener('click', handleTelegramClick);
    document.getElementById('btn-kvkk-ack')?.addEventListener('click', acknowledgeKvkk);
    document.getElementById('btn-kvkk-wipe-all')?.addEventListener('click', wipeAllLocalData);
    document.getElementById('btn-wipe-all-data')?.addEventListener('click', wipeAllLocalData);

    const handleBackupPwSubmit = () => {
      if (!backupPwResolver) return;
      const inputEl = document.getElementById('backup-pw-input');
      const confirmEl = document.getElementById('backup-pw-confirm');
      const errorEl = document.getElementById('backup-pw-error');
      const pwd = inputEl ? inputEl.value : '';
      const isEncrypt = backupPwResolver.mode === 'encrypt';
      const showPwErr = (msg) => {
        if (errorEl) {
          errorEl.textContent = msg;
          errorEl.hidden = false;
        }
      };

      if (isEncrypt) {
        if (pwd.length < 6) {
          showPwErr('Parola en az 6 karakter olmalıdır.');
          inputEl?.focus();
          return;
        }
        const pwd2 = confirmEl ? confirmEl.value : '';
        if (pwd !== pwd2) {
          showPwErr('Girilen parolalar eşleşmiyor.');
          confirmEl?.focus();
          return;
        }
        finishBackupPasswordPrompt({ canceled: false, encrypted: true, password: pwd });
      } else {
        if (!pwd) {
          showPwErr('Lütfen yedek parolasını girin.');
          inputEl?.focus();
          return;
        }
        finishBackupPasswordPrompt({ canceled: false, encrypted: true, password: pwd });
      }
    };

    document.getElementById('btn-backup-pw-submit')?.addEventListener('click', handleBackupPwSubmit);
    document.getElementById('btn-backup-pw-cancel')?.addEventListener('click', () => finishBackupPasswordPrompt({ canceled: true }));
    document.getElementById('btn-backup-pw-close')?.addEventListener('click', () => finishBackupPasswordPrompt({ canceled: true }));
    document.getElementById('backup-pw-backdrop')?.addEventListener('click', () => finishBackupPasswordPrompt({ canceled: true }));
    document.getElementById('btn-backup-pw-plain')?.addEventListener('click', () => {
      const ok = confirm(
        'KVKK Uyarısı: Şifresiz yedek dosyası öğrenci isim, numara ve sınav yerleşim bilgilerini düz metin olarak içerir. Yalnızca kişisel, şifreli cihazınızda saklayacaksanız devam ediniz.\n\nYedek şifresiz kaydedilsin mi?'
      );
      if (ok) {
        finishBackupPasswordPrompt({ canceled: false, encrypted: false, password: '' });
      }
    });
    document.getElementById('backup-pw-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (backupPwResolver && backupPwResolver.mode === 'encrypt') {
          document.getElementById('backup-pw-confirm')?.focus();
        } else {
          handleBackupPwSubmit();
        }
      }
    });
    document.getElementById('backup-pw-confirm')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleBackupPwSubmit();
    });

    if (hasAndroidSaf()) {
      const androidActions = document.getElementById('backup-android-actions');
      if (androidActions) androidActions.hidden = false;
      const exportLabel = document.getElementById('btn-export-label');
      if (exportLabel) exportLabel.textContent = 'Cihaz Konumu Seçerek Şifreli Yedekle';
      const importLabel = document.getElementById('btn-import-label');
      if (importLabel) importLabel.textContent = 'Cihazdan Yedek Geri Yükle';
      const hintEl = document.getElementById('backup-hint-text');
      if (hintEl) {
        hintEl.textContent =
          'Yedek dosyalarını cihazınızın yerel klasörüne AES-256 parolalı olarak kaydedebilir veya geri yükleyebilirsiniz. KVKK gereği öğrenci verisi içeren yedekleri bulut servislerine (Google Drive/OneDrive) yüklemeyiniz.';
      }
    }

    document.getElementById('btn-recheck-update')?.addEventListener('click', () => checkUpdates(true));
    document.getElementById('btn-export-unified')?.addEventListener('click', () => exportUnifiedBackup());
    document.getElementById('btn-quicksave-unified')?.addEventListener('click', () => quickSaveUnifiedBackup());

    const restoreInput = document.getElementById('unified-restore-input');
    if (restoreInput && (/Android/i.test(navigator.userAgent || '') || Boolean(window.CebirciAndroid))) {
      restoreInput.removeAttribute('accept');
    }
    document.getElementById('btn-import-unified')?.addEventListener('click', async () => {
      if (hasAndroidSaf()) {
        const res = await callAndroidSaf((cbId) => window.CebirciAndroid.openBackupSaf(cbId));
        if (!res || res.canceled) return;
        if (!res.ok) {
          alert('Yedek okunamadı: ' + (res.error || 'Bilinmeyen hata'));
          return;
        }
        const text = window.CebirciAndroid.consumeSafReadResult(res.token);
        await handleRestoreJsonText(text);
      } else {
        restoreInput?.click();
      }
    });
    restoreInput?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      await handleRestoreFile(f);
    });

    const rosterExcelInput = document.getElementById('roster-excel-input');
    document.getElementById('btn-roster-upload')?.addEventListener('click', () => rosterExcelInput?.click());
    rosterExcelInput?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !window.CebirciRoster) return;
      try {
        const buf = await f.arrayBuffer();
        const parsed = window.CebirciRoster.parseArrayBuffer(buf);
        if (parsed.studentCount === 0) {
          alert('Excel dosyasında geçerli öğrenci listesi bulunamadı. Lütfen e-Okul Excel (Sadece Veri) dosyasını seçin.');
          return;
        }
        const res = window.CebirciRoster.mergeParsedClasses(parsed.parsedClasses, 'shell');
        updateRosterBadges();
        refreshRosterModal();
        broadcastRosterUpdate();
        showToast(`Havuz güncellendi: ${res.totalClasses} şube · ${res.totalStudents} öğrenci`);
      } catch (err) {
        alert('Excel okunamadı: ' + (err.message || err));
      }
    });

    document.getElementById('btn-roster-seed')?.addEventListener('click', async () => {
      if (!window.CebirciRoster) return;
      const res = await window.CebirciRoster.seedFromExistingApps(true);
      updateRosterBadges();
      refreshRosterModal();
      broadcastRosterUpdate();
      const stats = window.CebirciRoster.getStats();
      if (stats.studentCount > 0) {
        showToast(`Mevcut uygulamalardan ${stats.studentCount} öğrenci havuza aktarıldı.`);
        const withGender = (stats.femaleCount || 0) + (stats.maleCount || 0);
        if (withGender === 0) {
          alert('Mevcut verilerinizde cinsiyet bilgisi bulunmuyor. Cinsiyet bilgilerinin yer alması için lütfen e-Okul Excel listesini yeniden yükleyiniz.');
        } else if (withGender < stats.studentCount) {
          const missingCount = stats.studentCount - withGender;
          alert(`Mevcut verilerdeki ${missingCount} öğrencinin cinsiyet bilgisi bulunmuyor. Tüm cinsiyet bilgilerinin güncellenmesi için e-Okul Excel listesini yeniden yükleyebilirsiniz.`);
        }
      } else {
        showToast('Mevcut uygulamalarda aktarılacak öğrenci bulunamadı.');
      }
    });

    document.getElementById('btn-roster-clear')?.addEventListener('click', () => {
      if (!window.CebirciRoster) return;
      const stats = window.CebirciRoster.getStats();
      if (stats.classCount === 0 && stats.studentCount === 0) return;
      if (!confirm('Ortak öğrenci havuzu temizlenecek. Uygulamaların kendi içindeki veriler silinmez. Devam edilsin mi?')) {
        return;
      }
      window.CebirciRoster.clear();
      activeRosterDetailClass = null;
      updateRosterBadges();
      refreshRosterModal();
      broadcastRosterUpdate();
      showToast('Ortak öğrenci havuzu temizlendi.');
    });

    document.getElementById('btn-roster-add-class')?.addEventListener('click', () => {
      if (!window.CebirciRoster) return;
      const nameEl = document.getElementById('roster-new-class-name');
      const studentsEl = document.getElementById('roster-new-class-students');
      const previewEl = document.getElementById('roster-new-class-preview');
      if (nameEl) nameEl.value = '';
      if (studentsEl) studentsEl.value = '';
      if (previewEl) {
        previewEl.textContent = 'Boş bırakırsanız sadece şube oluşturulur.';
        previewEl.className = 'roster-paste-preview';
      }
      openModal('roster-add-class-modal');
      setTimeout(() => nameEl?.focus(), 30);
    });

    function splitPastedLine(line) {
      if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
      if (line.includes(';')) return line.split(';').map((c) => c.trim());
      if (line.includes('|')) return line.split('|').map((c) => c.trim());
      if (line.includes(',')) return line.split(',').map((c) => c.trim());
      if (/\s{2,}/.test(line)) return line.split(/\s{2,}/).map((c) => c.trim());
      return [line.trim()];
    }

    function isLikelyGenderToken(val) {
      const s = String(val || '').trim().toLocaleLowerCase('tr-TR');
      return s === 'k' || s === 'e' || s === 'kız' || s === 'kiz' || s === 'erkek' || s === 'bay' || s === 'bayan';
    }

    function isHeaderRow(cols) {
      const joined = cols.slice(0, 4).join(' ').toLocaleLowerCase('tr-TR');
      const hasHeaderWord = /\b(şube|sube|sınıf|sinif|numara|okul\s*no|adı\s*soyadı|adi\s*soyadi|ad\s*soyad|cinsiyet)\b/i.test(joined);
      if (!hasHeaderWord) return false;
      return !cols.some((c) => /^\d+$/.test(c));
    }

    function formatGenderWord(raw) {
      const s = String(raw || '').trim().toLocaleLowerCase('tr-TR');
      if (s === 'k' || s === 'kız' || s === 'kiz' || s === 'bayan') return 'Kız';
      if (s === 'e' || s === 'erkek' || s === 'bay') return 'Erkek';
      return raw;
    }

    function normalizePastedTextGenders(rawText) {
      return String(rawText || '')
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          let sep = null;
          if (line.includes('\t')) sep = '\t';
          else if (line.includes(';')) sep = ';';
          else if (line.includes('|')) sep = '|';
          else if (line.includes(',')) sep = ',';

          if (sep) {
            const parts = line.split(sep);
            const lastIdx = parts.length - 1;
            const lastClean = parts[lastIdx].trim();
            if (isLikelyGenderToken(lastClean)) {
              parts[lastIdx] = formatGenderWord(lastClean);
              return parts.join(sep);
            }
            return line;
          }

          return line.replace(/(\s+)(k|e|kız|kiz|erkek)(\s*)$/i, (_, sp, tok, end) => {
            return sp + formatGenderWord(tok) + end;
          });
        })
        .join('\n');
    }

    function parsePastedMultiClassText(rawText) {
      const lines = String(rawText || '').split(/\r?\n/);
      const parsedClasses = {};
      let studentCount = 0;
      let missingGenderCount = 0;
      let skippedLines = 0;

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        let cols = splitPastedLine(line).filter((c, idx, arr) => !(idx === arr.length - 1 && c === ''));

        if (cols.length === 1) {
          const tokens = line.split(/\s+/);
          if (tokens.length >= 3) {
            const lastTok = tokens[tokens.length - 1];
            if (isLikelyGenderToken(lastTok) && tokens.length >= 4) {
              cols = [tokens[0], tokens[1], tokens.slice(2, -1).join(' '), lastTok];
            } else {
              cols = [tokens[0], tokens[1], tokens.slice(2).join(' '), ''];
            }
          }
        }

        if (isHeaderRow(cols)) continue;
        if (cols.length < 3) {
          skippedLines++;
          continue;
        }

        const rawCls = cols[0];
        const no = cols[1];
        let fullName = cols[2];
        let gender = cols[3] || '';

        if (cols.length >= 5 && isLikelyGenderToken(cols[cols.length - 1])) {
          fullName = cols.slice(2, -1).join(' ').trim();
          gender = cols[cols.length - 1];
        }

        const clsName = window.CebirciRoster.normalizeClassName(rawCls);
        if (!clsName || !no || !fullName) {
          skippedLines++;
          continue;
        }

        const normGender = window.CebirciRoster.normalizeGender(gender);
        if (!normGender) missingGenderCount++;

        if (!parsedClasses[clsName]) parsedClasses[clsName] = [];
        parsedClasses[clsName].push({
          no,
          fullName,
          gender: normGender
        });
        studentCount++;
      }

      return {
        parsedClasses,
        classCount: Object.keys(parsedClasses).length,
        studentCount,
        missingGenderCount,
        skippedLines
      };
    }

    function parsePastedSingleClassText(rawText) {
      const lines = String(rawText || '').split(/\r?\n/);
      const students = [];
      let missingGenderCount = 0;
      let skippedLines = 0;

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        let cols = splitPastedLine(line).filter((c, idx, arr) => !(idx === arr.length - 1 && c === ''));

        if (cols.length === 1) {
          const tokens = line.split(/\s+/);
          if (tokens.length >= 2) {
            const lastTok = tokens[tokens.length - 1];
            if (isLikelyGenderToken(lastTok) && tokens.length >= 3) {
              cols = [tokens[0], tokens.slice(1, -1).join(' '), lastTok];
            } else {
              cols = [tokens[0], tokens.slice(1).join(' '), ''];
            }
          }
        }

        if (isHeaderRow(cols)) continue;
        if (cols.length < 2) {
          skippedLines++;
          continue;
        }

        const no = cols[0];
        let fullName = cols[1];
        let gender = cols[2] || '';

        if (cols.length >= 4 && isLikelyGenderToken(cols[cols.length - 1])) {
          fullName = cols.slice(1, -1).join(' ').trim();
          gender = cols[cols.length - 1];
        }

        if (!no || !fullName) {
          skippedLines++;
          continue;
        }

        const normGender = window.CebirciRoster.normalizeGender(gender);
        if (!normGender) missingGenderCount++;

        students.push({
          no,
          fullName,
          gender: normGender
        });
      }

      return { students, missingGenderCount, skippedLines };
    }

    const pasteTextareaEl = document.getElementById('roster-paste-textarea');
    const pastePreviewEl = document.getElementById('roster-paste-preview');

    function updatePastePreview() {
      if (!pastePreviewEl || !window.CebirciRoster) return;
      const text = pasteTextareaEl ? pasteTextareaEl.value : '';
      if (!text.trim()) {
        pastePreviewEl.textContent = 'Yapıştırılan satırlar burada otomatik özetlenir.';
        pastePreviewEl.className = 'roster-paste-preview';
        return;
      }
      const res = parsePastedMultiClassText(text);
      if (res.studentCount > 0) {
        const skipNote = res.skippedLines > 0 ? ` (${res.skippedLines} satır atlandı)` : '';
        if (res.missingGenderCount > 0) {
          pastePreviewEl.textContent = `${res.classCount} şube · ${res.studentCount} öğrenci algılandı${skipNote} — ⚠ ${res.missingGenderCount} öğrencinin cinsiyet bilgisi eksik! Lütfen doğru formatta liste yapıştırın.`;
          pastePreviewEl.className = 'roster-paste-preview is-warn';
        } else {
          pastePreviewEl.textContent = `${res.classCount} şube · ${res.studentCount} öğrenci algılandı${skipNote}`;
          pastePreviewEl.className = 'roster-paste-preview is-valid';
        }
      } else {
        pastePreviewEl.textContent = 'Geçerli satır algılanamadı. Sütun sırası: Şube - Numara - Adı Soyadı - Cinsiyet';
        pastePreviewEl.className = 'roster-paste-preview is-warn';
      }
    }

    document.getElementById('btn-roster-paste')?.addEventListener('click', () => {
      if (!window.CebirciRoster) return;
      if (pasteTextareaEl) pasteTextareaEl.value = '';
      updatePastePreview();
      openModal('roster-paste-modal');
      setTimeout(() => pasteTextareaEl?.focus(), 30);
    });

    pasteTextareaEl?.addEventListener('paste', () => {
      setTimeout(() => {
        if (!pasteTextareaEl) return;
        const converted = normalizePastedTextGenders(pasteTextareaEl.value);
        if (converted !== pasteTextareaEl.value) {
          pasteTextareaEl.value = converted;
        }
        updatePastePreview();
      }, 0);
    });

    pasteTextareaEl?.addEventListener('input', updatePastePreview);

    document.getElementById('btn-roster-paste-save')?.addEventListener('click', () => {
      if (!window.CebirciRoster) return;
      if (pasteTextareaEl) {
        const converted = normalizePastedTextGenders(pasteTextareaEl.value);
        if (converted !== pasteTextareaEl.value) {
          pasteTextareaEl.value = converted;
          updatePastePreview();
        }
      }
      const parsed = parsePastedMultiClassText(pasteTextareaEl ? pasteTextareaEl.value : '');
      if (parsed.studentCount === 0) {
        alert('Lütfen "Şube - Numara - Adı Soyadı - Cinsiyet" formatında geçerli öğrenci satırları yapıştırın.');
        pasteTextareaEl?.focus();
        return;
      }
      if (parsed.missingGenderCount > 0) {
        const proceed = confirm(
          `⚠️ ${parsed.missingGenderCount} öğrencinin cinsiyet bilgisi eksik!\nLütfen doğru formatta liste yapıştırın (Şube - Numara - Adı Soyadı - Cinsiyet).\n\nYine de cinsiyet bilgisi eksik olarak kaydetmek istiyor musunuz?`
        );
        if (!proceed) return;
      }
      const res = window.CebirciRoster.mergeParsedClasses(parsed.parsedClasses, 'paste');
      closeModal('roster-paste-modal');
      updateRosterBadges();
      refreshRosterModal();
      broadcastRosterUpdate();
      showToast(`Listeden ${parsed.studentCount} öğrenci (${parsed.classCount} şube) havuza aktarıldı. Toplam: ${res.totalStudents} öğrenci.`);
    });

    const newClassNameEl = document.getElementById('roster-new-class-name');
    const newClassStudentsEl = document.getElementById('roster-new-class-students');
    const newClassPreviewEl = document.getElementById('roster-new-class-preview');

    function updateNewClassPreview() {
      if (!newClassPreviewEl || !window.CebirciRoster) return;
      const text = newClassStudentsEl ? newClassStudentsEl.value : '';
      if (!text.trim()) {
        newClassPreviewEl.textContent = 'Boş bırakırsanız sadece şube oluşturulur.';
        newClassPreviewEl.className = 'roster-paste-preview';
        return;
      }
      const res = parsePastedSingleClassText(text);
      if (res.students.length > 0) {
        const skipNote = res.skippedLines > 0 ? ` (${res.skippedLines} satır atlandı)` : '';
        if (res.missingGenderCount > 0) {
          newClassPreviewEl.textContent = `${res.students.length} öğrenci algılandı${skipNote} — ⚠ ${res.missingGenderCount} öğrencinin cinsiyet bilgisi eksik! Lütfen doğru formatta liste yapıştırın.`;
          newClassPreviewEl.className = 'roster-paste-preview is-warn';
        } else {
          newClassPreviewEl.textContent = `${res.students.length} öğrenci algılandı${skipNote}`;
          newClassPreviewEl.className = 'roster-paste-preview is-valid';
        }
      } else {
        newClassPreviewEl.textContent = 'Geçerli satır algılanamadı. Sütun sırası: Numara - Adı Soyadı - Cinsiyet';
        newClassPreviewEl.className = 'roster-paste-preview is-warn';
      }
    }

    newClassStudentsEl?.addEventListener('paste', () => {
      setTimeout(() => {
        if (!newClassStudentsEl) return;
        const converted = normalizePastedTextGenders(newClassStudentsEl.value);
        if (converted !== newClassStudentsEl.value) {
          newClassStudentsEl.value = converted;
        }
        updateNewClassPreview();
      }, 0);
    });

    newClassStudentsEl?.addEventListener('input', updateNewClassPreview);

    document.getElementById('btn-roster-add-class-save')?.addEventListener('click', () => {
      if (!window.CebirciRoster) return;
      const rawName = newClassNameEl ? newClassNameEl.value.trim() : '';
      if (!rawName) {
        alert('Lütfen şube adını girin (örn. 9/A).');
        newClassNameEl?.focus();
        return;
      }

      if (newClassStudentsEl) {
        const converted = normalizePastedTextGenders(newClassStudentsEl.value);
        if (converted !== newClassStudentsEl.value) {
          newClassStudentsEl.value = converted;
          updateNewClassPreview();
        }
      }

      const rawList = newClassStudentsEl ? newClassStudentsEl.value : '';
      const parsed = rawList.trim() ? parsePastedSingleClassText(rawList) : { students: [], missingGenderCount: 0, skippedLines: 0 };
      if (rawList.trim() && parsed.students.length === 0) {
        alert('Yapıştırılan öğrenci listesinde geçerli satır bulunamadı. Format: Numara - Adı Soyadı - Cinsiyet');
        newClassStudentsEl?.focus();
        return;
      }

      if (parsed.missingGenderCount > 0) {
        const proceed = confirm(
          `⚠️ ${parsed.missingGenderCount} öğrencinin cinsiyet bilgisi eksik!\nLütfen doğru formatta liste yapıştırın (Numara - Adı Soyadı - Cinsiyet).\n\nYine de cinsiyet bilgisi eksik olarak kaydetmek istiyor musunuz?`
        );
        if (!proceed) return;
      }

      const res = window.CebirciRoster.createClass(rawName);
      if (!res.ok) {
        if (res.exists && res.className) {
          if (parsed.students.length > 0) {
            if (!confirm(`${res.className} şubesi zaten mevcut. Yapıştırılan ${parsed.students.length} öğrenci bu şubeye eklensin mi?`)) {
              return;
            }
            window.CebirciRoster.mergeParsedClasses({ [res.className]: parsed.students }, 'shell');
            closeModal('roster-add-class-modal');
            activeRosterDetailClass = res.className;
            editingRosterStudentNo = null;
            movingRosterStudentNo = null;
            rosterSearchQuery = '';
            updateRosterBadges();
            refreshRosterModal();
            broadcastRosterUpdate();
            showToast(`${res.className} şubesine ${parsed.students.length} öğrenci eklendi.`);
            return;
          }
          alert(res.error || 'Şube zaten mevcut.');
          closeModal('roster-add-class-modal');
          activeRosterDetailClass = res.className;
          refreshRosterModal();
          return;
        }
        alert(res.error || 'Şube oluşturulamadı.');
        return;
      }

      if (parsed.students.length > 0) {
        window.CebirciRoster.mergeParsedClasses({ [res.className]: parsed.students }, 'shell');
      }

      closeModal('roster-add-class-modal');
      activeRosterDetailClass = res.className;
      editingRosterStudentNo = null;
      movingRosterStudentNo = null;
      rosterSearchQuery = '';
      updateRosterBadges();
      refreshRosterModal();
      broadcastRosterUpdate();
      showToast(
        parsed.students.length > 0
          ? `${res.className} şubesi oluşturuldu ve ${parsed.students.length} öğrenci eklendi.`
          : `${res.className} şubesi oluşturuldu.`
      );
    });

    document.getElementById('btn-roster-back')?.addEventListener('click', () => {
      activeRosterDetailClass = null;
      editingRosterStudentNo = null;
      movingRosterStudentNo = null;
      const addForm = document.getElementById('roster-add-form');
      if (addForm) addForm.hidden = true;
      refreshRosterModal();
    });

    document.getElementById('btn-roster-detail-rename')?.addEventListener('click', () => {
      if (activeRosterDetailClass) promptRenameClass(activeRosterDetailClass);
    });

    document.getElementById('btn-roster-rename-class-save')?.addEventListener('click', submitRenameClass);
    document.getElementById('roster-rename-class-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitRenameClass();
    });

    document.getElementById('btn-roster-detail-delete')?.addEventListener('click', () => {
      if (!window.CebirciRoster || !activeRosterDetailClass) return;
      const target = activeRosterDetailClass;
      if (!confirm(`${target} şubesi ortak havuzdan silinsin mi? (Uygulamalardaki mevcut verileriniz silinmez.)`)) return;
      window.CebirciRoster.deleteClass(target);
      activeRosterDetailClass = null;
      editingRosterStudentNo = null;
      movingRosterStudentNo = null;
      updateRosterBadges();
      refreshRosterModal();
      broadcastRosterUpdate();
      showToast(`${target} şubesi silindi.`);
    });

    const addFormEl = document.getElementById('roster-add-form');
    const addNoEl = document.getElementById('roster-add-no');
    const addNameEl = document.getElementById('roster-add-name');
    const addGenderEl = document.getElementById('roster-add-gender');

    document.getElementById('btn-roster-toggle-add')?.addEventListener('click', () => {
      if (!addFormEl) return;
      addFormEl.hidden = !addFormEl.hidden;
      if (!addFormEl.hidden) addNoEl?.focus();
    });

    document.getElementById('btn-roster-add-cancel')?.addEventListener('click', () => {
      if (addFormEl) addFormEl.hidden = true;
    });

    const submitAddStudent = () => {
      if (!window.CebirciRoster || !activeRosterDetailClass) return;
      const res = window.CebirciRoster.addStudent(activeRosterDetailClass, {
        no: addNoEl ? addNoEl.value : '',
        fullName: addNameEl ? addNameEl.value : '',
        gender: addGenderEl ? addGenderEl.value : ''
      });
      if (!res.ok) {
        alert(res.error || 'Öğrenci eklenemedi.');
        return;
      }
      if (addNoEl) addNoEl.value = '';
      if (addNameEl) addNameEl.value = '';
      if (addGenderEl) addGenderEl.value = '';
      updateRosterBadges();
      refreshRosterModal();
      broadcastRosterUpdate();
      showToast(`${res.student.fullName} eklendi.`);
      addNoEl?.focus();
    };

    document.getElementById('btn-roster-add-save')?.addEventListener('click', submitAddStudent);
    addNameEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitAddStudent();
    });

    document.getElementById('roster-student-search')?.addEventListener('input', (e) => {
      rosterSearchQuery = e.target.value || '';
      refreshRosterModal();
    });

    // --- DERS VE ÖĞRETMEN HAVUZU OLAYLARI ---
    document.querySelectorAll('[data-pool-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setSchoolPoolTab(btn.dataset.poolTab);
      });
    });

    const quickCourseInp = document.getElementById('pool-quick-course-name');
    const submitQuickCourse = () => {
      if (!window.CebirciSchoolPool || !quickCourseInp) return;
      const res = window.CebirciSchoolPool.addCourse({ name: quickCourseInp.value, grades: [], classes: [] });
      if (!res.ok) {
        alert(res.error || 'Ders eklenemedi.');
        quickCourseInp.focus();
        return;
      }
      quickCourseInp.value = '';
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast(`"${res.course.name}" ders havuzuna eklendi.`);
      quickCourseInp.focus();
    };
    document.getElementById('btn-pool-add-course')?.addEventListener('click', submitQuickCourse);
    quickCourseInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitQuickCourse();
    });

    document.getElementById('pool-course-search')?.addEventListener('input', (e) => {
      poolCourseSearch = e.target.value || '';
      refreshSchoolPoolModal();
    });

    document.getElementById('btn-pool-clear-courses')?.addEventListener('click', () => {
      if (!window.CebirciSchoolPool) return;
      const stats = window.CebirciSchoolPool.getStats();
      if (stats.courseCount === 0) return;
      if (!confirm('Ders havuzundaki tüm dersler silinecek. Devam edilsin mi?')) return;
      window.CebirciSchoolPool.clearCourses();
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast('Ders havuzu temizlendi.');
    });

    // MEB Paket Önizleme Modalı Olayları
    document.getElementById('pool-meb-preset-search')?.addEventListener('input', (e) => {
      mebPresetSearch = e.target.value || '';
      renderMebPresetModalBody();
    });
    document.getElementById('btn-pool-preset-select-all')?.addEventListener('click', () => {
      const poolApi = window.CebirciSchoolPool;
      const preset = poolApi && poolApi.MEB_PRESETS.find((p) => p.id === activeMebPresetId);
      if (!preset) return;
      const q = mebPresetSearch.trim().toLocaleLowerCase('tr-TR');
      preset.groups.forEach((grp, gi) => {
        grp.courses.forEach((c, ci) => {
          if (!q || c.name.toLocaleLowerCase('tr-TR').includes(q)) {
            mebPresetSelectedKeys.add(getPresetCourseKey(gi, ci));
          }
        });
      });
      renderMebPresetModalBody();
    });
    document.getElementById('btn-pool-preset-clear-all')?.addEventListener('click', () => {
      mebPresetSelectedKeys.clear();
      renderMebPresetModalBody();
    });
    document.getElementById('btn-pool-preset-apply')?.addEventListener('click', () => {
      const poolApi = window.CebirciSchoolPool;
      const preset = poolApi && poolApi.MEB_PRESETS.find((p) => p.id === activeMebPresetId);
      if (!preset || mebPresetSelectedKeys.size === 0) return;
      const toAdd = [];
      preset.groups.forEach((grp, gi) => {
        grp.courses.forEach((c, ci) => {
          if (mebPresetSelectedKeys.has(getPresetCourseKey(gi, ci))) {
            toAdd.push({ name: c.name, grades: [...c.grades], classes: [] });
          }
        });
      });
      const res = poolApi.addCourses(toAdd, { mergeExisting: true });
      closeModal('pool-meb-preset-modal');
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast(`${res.added} yeni ders eklendi${res.updated ? `, ${res.updated} ders kapsamı birleştirildi` : ''}.`);
    });

    // Toplu Ders Yapıştır Modalı
    const bulkCoursesTextarea = document.getElementById('pool-bulk-courses-textarea');
    const bulkCoursesPreview = document.getElementById('pool-bulk-courses-preview');
    const updateBulkCoursesPreview = () => {
      if (!window.CebirciSchoolPool || !bulkCoursesPreview) return;
      const text = bulkCoursesTextarea ? bulkCoursesTextarea.value : '';
      if (!text.trim()) {
        bulkCoursesPreview.textContent = 'Yapıştırılan dersler burada özetlenir.';
        bulkCoursesPreview.className = 'roster-paste-preview';
        return;
      }
      const parsed = window.CebirciSchoolPool.parseCoursesText(text, []);
      if (parsed.length > 0) {
        bulkCoursesPreview.textContent = `${parsed.length} benzersiz ders algılandı.`;
        bulkCoursesPreview.className = 'roster-paste-preview is-valid';
      } else {
        bulkCoursesPreview.textContent = 'Geçerli ders adı bulunamadı.';
        bulkCoursesPreview.className = 'roster-paste-preview is-warn';
      }
    };
    document.getElementById('btn-pool-bulk-courses')?.addEventListener('click', () => {
      if (!window.CebirciSchoolPool) return;
      const gradesWrap = document.getElementById('pool-bulk-course-grades');
      if (gradesWrap) {
        gradesWrap.innerHTML = '';
        getAvailableGradeListForPool().forEach((g) => {
          const lbl = document.createElement('label');
          lbl.className = 'pool-check-chip';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = g;
          const sp = document.createElement('span');
          sp.textContent = `${g}. Sınıf`;
          lbl.append(cb, sp);
          gradesWrap.appendChild(lbl);
        });
      }
      if (bulkCoursesTextarea) bulkCoursesTextarea.value = '';
      updateBulkCoursesPreview();
      openModal('pool-bulk-courses-modal');
      setTimeout(() => bulkCoursesTextarea?.focus(), 30);
    });
    bulkCoursesTextarea?.addEventListener('input', updateBulkCoursesPreview);
    document.getElementById('btn-pool-bulk-courses-save')?.addEventListener('click', () => {
      if (!window.CebirciSchoolPool) return;
      const selectedGrades = Array.from(document.querySelectorAll('#pool-bulk-course-grades input:checked')).map((c) => c.value);
      const parsed = window.CebirciSchoolPool.parseCoursesText(bulkCoursesTextarea ? bulkCoursesTextarea.value : '', selectedGrades);
      if (parsed.length === 0) {
        alert('Lütfen en az bir ders adı yapıştırın.');
        bulkCoursesTextarea?.focus();
        return;
      }
      const res = window.CebirciSchoolPool.addCourses(parsed, { mergeExisting: true });
      closeModal('pool-bulk-courses-modal');
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast(`${res.added} ders havuza eklendi. Toplam: ${res.total} ders.`);
    });

    // Ders Düzenle / Kapsam Modalı
    document.getElementById('btn-pool-edit-course-all')?.addEventListener('click', () => {
      document.querySelectorAll('#pool-edit-course-grades input[type="checkbox"]').forEach((cb) => { cb.checked = false; });
      document.querySelectorAll('#pool-edit-course-classes input[type="checkbox"]').forEach((cb) => { cb.checked = false; });
    });
    document.getElementById('btn-pool-edit-course-save')?.addEventListener('click', () => {
      if (!window.CebirciSchoolPool || !editingPoolCourseOldName) return;
      const nameVal = document.getElementById('pool-edit-course-name')?.value || '';
      const grades = Array.from(document.querySelectorAll('#pool-edit-course-grades input:checked')).map((c) => c.value);
      const classes = Array.from(document.querySelectorAll('#pool-edit-course-classes input:checked')).map((c) => c.value);
      const res = window.CebirciSchoolPool.updateCourse(editingPoolCourseOldName, { name: nameVal, grades, classes });
      if (!res.ok) {
        alert(res.error || 'Ders güncellenemedi.');
        return;
      }
      editingPoolCourseOldName = null;
      closeModal('pool-edit-course-modal');
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast(`"${res.course.name}" güncellendi.`);
    });

    // Öğretmen Havuzu Olayları
    const quickTeacherNameInp = document.getElementById('pool-quick-teacher-name');
    const quickTeacherBranchInp = document.getElementById('pool-quick-teacher-branch');
    const submitQuickTeacher = () => {
      if (!window.CebirciSchoolPool || !quickTeacherNameInp) return;
      const res = window.CebirciSchoolPool.addTeacher(
        quickTeacherNameInp.value,
        quickTeacherBranchInp ? quickTeacherBranchInp.value : ''
      );
      if (!res.ok) {
        alert(res.error || 'Öğretmen eklenemedi.');
        quickTeacherNameInp.focus();
        return;
      }
      quickTeacherNameInp.value = '';
      if (quickTeacherBranchInp) quickTeacherBranchInp.value = '';
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast(res.updated ? `"${res.teacher.name}" branşı güncellendi.` : `"${res.teacher.name}" eklendi.`);
      quickTeacherNameInp.focus();
    };
    document.getElementById('btn-pool-add-teacher')?.addEventListener('click', submitQuickTeacher);
    [quickTeacherNameInp, quickTeacherBranchInp].forEach((inp) => {
      inp?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitQuickTeacher();
      });
    });

    document.getElementById('pool-teacher-search')?.addEventListener('input', (e) => {
      poolTeacherSearch = e.target.value || '';
      refreshSchoolPoolModal();
    });

    document.getElementById('btn-pool-clear-teachers')?.addEventListener('click', () => {
      if (!window.CebirciSchoolPool) return;
      const stats = window.CebirciSchoolPool.getStats();
      if (stats.teacherCount === 0) return;
      if (!confirm('Öğretmen havuzundaki tüm kayıtlar silinecek. Mevcut sınav oturumlarına daha önce atanmış gözetmen adları korunur. Devam edilsin mi?')) return;
      window.CebirciSchoolPool.clearTeachers();
      editingPoolTeacherName = null;
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast('Öğretmen havuzu temizlendi.');
    });

    // Excel'den Öğretmen Yükle
    const teacherExcelInput = document.getElementById('pool-teacher-excel-input');
    document.getElementById('btn-pool-teacher-excel')?.addEventListener('click', () => teacherExcelInput?.click());
    teacherExcelInput?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f || !window.CebirciSchoolPool) return;
      try {
        const buf = await f.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const parsed = window.CebirciSchoolPool.parseTeachersWorkbook(wb);
        if (!parsed.teachers.length) {
          alert('Excel dosyasında geçerli öğretmen ismi bulunamadı.');
          return;
        }
        const res = window.CebirciSchoolPool.addTeachers(parsed.teachers);
        updateSchoolPoolBadges();
        refreshSchoolPoolModal();
        broadcastSchoolPoolUpdate();
        showToast(`${res.added} yeni öğretmen eklendi${res.updated ? `, ${res.updated} güncellendi` : ''}. Toplam: ${res.total}`);
      } catch (err) {
        alert('Excel dosyası okunamadı: ' + (err.message || err));
      }
    });

    // Toplu Öğretmen Yapıştır Modalı
    const bulkTeachersTextarea = document.getElementById('pool-bulk-teachers-textarea');
    const bulkTeachersPreview = document.getElementById('pool-bulk-teachers-preview');
    const updateBulkTeachersPreview = () => {
      if (!window.CebirciSchoolPool || !bulkTeachersPreview) return;
      const text = bulkTeachersTextarea ? bulkTeachersTextarea.value : '';
      if (!text.trim()) {
        bulkTeachersPreview.textContent = 'Yapıştırılan öğretmenler burada özetlenir.';
        bulkTeachersPreview.className = 'roster-paste-preview';
        return;
      }
      const parsed = window.CebirciSchoolPool.parseTeachersText(text);
      if (parsed.teachers.length > 0) {
        const withBranch = parsed.teachers.filter((t) => t.branch).length;
        const brNote = withBranch > 0 ? ` (${withBranch} branş algılandı)` : '';
        bulkTeachersPreview.textContent = `${parsed.teachers.length} öğretmen algılandı${brNote}.`;
        bulkTeachersPreview.className = 'roster-paste-preview is-valid';
      } else {
        bulkTeachersPreview.textContent = 'Geçerli öğretmen satırı algılanamadı.';
        bulkTeachersPreview.className = 'roster-paste-preview is-warn';
      }
    };
    document.getElementById('btn-pool-bulk-teachers')?.addEventListener('click', () => {
      if (bulkTeachersTextarea) bulkTeachersTextarea.value = '';
      updateBulkTeachersPreview();
      openModal('pool-bulk-teachers-modal');
      setTimeout(() => bulkTeachersTextarea?.focus(), 30);
    });
    bulkTeachersTextarea?.addEventListener('input', updateBulkTeachersPreview);
    document.getElementById('btn-pool-bulk-teachers-save')?.addEventListener('click', () => {
      if (!window.CebirciSchoolPool) return;
      const parsed = window.CebirciSchoolPool.parseTeachersText(bulkTeachersTextarea ? bulkTeachersTextarea.value : '');
      if (!parsed.teachers.length) {
        alert('Lütfen en az bir öğretmen adı yapıştırın.');
        bulkTeachersTextarea?.focus();
        return;
      }
      const res = window.CebirciSchoolPool.addTeachers(parsed.teachers);
      closeModal('pool-bulk-teachers-modal');
      updateSchoolPoolBadges();
      refreshSchoolPoolModal();
      broadcastSchoolPoolUpdate();
      showToast(`${res.added} öğretmen eklendi${res.updated ? `, ${res.updated} güncellendi` : ''}. Toplam: ${res.total}`);
    });

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => {
        const targetId = el.dataset.closeModal;
        if (targetId === 'kvkk-modal' && kvkkRequireAck) return;
        closeModal(targetId);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (backupPwResolver) {
          finishBackupPasswordPrompt({ canceled: true });
          return;
        }
        closeTopbarMenu();
        const pasteModal = document.getElementById('roster-paste-modal');
        const addClassModal = document.getElementById('roster-add-class-modal');
        const renameClassModal = document.getElementById('roster-rename-class-modal');
        const poolSubModals = [
          'pool-meb-preset-modal',
          'pool-bulk-courses-modal',
          'pool-edit-course-modal',
          'pool-bulk-teachers-modal'
        ];
        const hasOpenPoolSub = poolSubModals.some((id) => {
          const el = document.getElementById(id);
          return el && !el.hidden;
        });
        if (hasOpenPoolSub) {
          poolSubModals.forEach(closeModal);
          return;
        }
        if ((pasteModal && !pasteModal.hidden) || (addClassModal && !addClassModal.hidden) || (renameClassModal && !renameClassModal.hidden)) {
          closeModal('roster-paste-modal');
          closeModal('roster-add-class-modal');
          closeModal('roster-rename-class-modal');
          return;
        }
        closeModal('roster-modal');
        closeModal('school-pool-modal');
        closeModal('backup-modal');
        closeModal('update-modal');
        if (!kvkkRequireAck) closeModal('kvkk-modal');
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        if (APPS[idx]) {
          e.preventDefault();
          switchApp(APPS[idx].id);
        }
      }
    });

    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'cebirci-shortcut') {
        const idx = parseInt(e.data.key, 10) - 1;
        if (APPS[idx]) switchApp(APPS[idx].id);
      } else if (e.data && e.data.type === 'cebirci-roster-updated') {
        updateRosterBadges();
        const modal = document.getElementById('roster-modal');
        if (modal && !modal.hidden) refreshRosterModal();
        broadcastRosterUpdate(e.source);
      } else if (e.data && e.data.type === 'cebirci-school-pool-updated') {
        updateSchoolPoolBadges();
        const pModal = document.getElementById('school-pool-modal');
        if (pModal && !pModal.hidden) refreshSchoolPoolModal();
        broadcastSchoolPoolUpdate(e.source);
      } else if (e.data && e.data.type === 'cebirci-open-school-pool') {
        openSchoolPoolModal(e.data.tab);
      }
    });

    if (window.CebirciRoster) {
      updateRosterBadges();
      window.CebirciRoster.seedFromExistingApps(false).then(() => {
        updateRosterBadges();
      });
    }

    if (window.CebirciSchoolPool) {
      window.CebirciSchoolPool.seedFromLegacyKelebek();
      updateSchoolPoolBadges();
    }

    // Gizlilik gereği açılışta otomatik dış ağ isteği yapılmaz (sürüm kontrolü tamamen manueldir).
    try {
      if (!localStorage.getItem(KVKK_ACK_KEY)) {
        setTimeout(() => openKvkkModal(true), 250);
      }
    } catch (_) {}
  }

  window.CebirciShell = {
    switchApp,
    showToast,
    getDashboardState: async () => {
      const engine = window.CebirciBackupEngine;
      const stats = engine && typeof engine.getLiveStats === 'function'
        ? await engine.getLiveStats()
        : null;
      return {
        version: String(window.CEBIRCI_VERSION || ''),
        hasUpdate: latestUpdateAvailable,
        stats
      };
    },
    listRecentBackups: async () => {
      const engine = window.CebirciBackupEngine;
      if (!engine || typeof engine.listHistorySnapshots !== 'function') {
        throw new Error('Yedekleme geçmişi kullanılamıyor.');
      }
      const items = await engine.listHistorySnapshots();
      return items.slice(0, 3).map((item) => ({
        id: item.id,
        createdAt: item.createdAt,
        sizeBytes: item.sizeBytes,
        summary: item.summary
      }));
    },
    restoreRecentBackup,
    deleteRecentBackup,
    openRosterModal,
    openSchoolPoolModal,
    openBackupModal,
    openKvkkModal: () => openKvkkModal(false),
    exportUnifiedBackup,
    wipeAllLocalData,
    openUpdateModal,
    openTelegramSupport: () => handleTelegramClick(),
    reloadAllFrames
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
