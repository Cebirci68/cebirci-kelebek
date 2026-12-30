(function () {
  const STORAGE_KEY = 'cebirci_shared_roster_v1';

  function createEmptyRoster() {
    return {
      version: 1,
      updatedAt: null,
      source: '',
      classes: {}
    };
  }

  function normalizeGender(raw) {
    if (!raw) return '';
    const g = String(raw).trim().toLocaleUpperCase('tr-TR');
    if (g === 'BAYAN' || g.startsWith('K')) return 'K';
    if (g === 'BAY' || g.startsWith('E')) return 'E';
    return '';
  }

  function cleanText(raw) {
    if (raw === undefined || raw === null) return '';
    return String(raw)
      .replace(/[\u00a0\u200b\ufeff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeStudentNo(raw) {
    let str = cleanText(raw);
    if (!str) return '';
    if (/^\d+\.0+$/.test(str)) {
      str = str.replace(/\.0+$/, '');
    }
    if (/^\d+$/.test(str)) {
      str = str.replace(/^0+(?=\d)/, '');
    }
    return str;
  }

  function normalizeNameKey(fullName) {
    return cleanText(fullName).toLocaleLowerCase('tr-TR');
  }

  function isNumericNo(no) {
    return /^\d+$/.test(normalizeStudentNo(no));
  }

  function normalizeClassName(raw) {
    if (!raw) return '';
    const str = cleanText(raw);
    const fullMatch = str.match(/(\d{1,2})\s*\.\s*S[ıiI]n[ıiI]f\s*[\/-]?\s*([A-ZÇĞİÖŞÜ])/i);
    if (fullMatch) {
      return `${parseInt(fullMatch[1], 10)}/${fullMatch[2].toLocaleUpperCase('tr-TR')}`;
    }
    const shortMatch = str.match(/^(\d{1,2})\s*[.\/\-\s]?\s*([A-ZÇĞİÖŞÜ])(?:\s+şubesi|\s+sınıfı)?$/i);
    if (shortMatch) {
      return `${parseInt(shortMatch[1], 10)}/${shortMatch[2].toLocaleUpperCase('tr-TR')}`;
    }
    return str;
  }

  function extractGrade(className) {
    const m = String(className || '').match(/^(\d{1,2})/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function sortClassNames(names) {
    return Array.from(names || []).sort((a, b) => {
      const ma = String(a).match(/^(\d{1,2})\s*[\/-]?\s*(.*)$/);
      const mb = String(b).match(/^(\d{1,2})\s*[\/-]?\s*(.*)$/);
      if (ma && mb) {
        const ga = parseInt(ma[1], 10);
        const gb = parseInt(mb[1], 10);
        if (ga !== gb) return ga - gb;
        return (ma[2] || '').localeCompare(mb[2] || '', 'tr-TR');
      }
      if (ma && !mb) return -1;
      if (!ma && mb) return 1;
      return String(a).localeCompare(String(b), 'tr-TR');
    });
  }

  function splitFullName(fullName) {
    const clean = cleanText(fullName);
    if (!clean) return { name: '', surname: '', fullName: '' };
    const parts = clean.split(' ');
    if (parts.length === 1) {
      return { name: parts[0], surname: '', fullName: parts[0] };
    }
    const surname = parts.pop();
    const name = parts.join(' ');
    return { name, surname, fullName: `${name} ${surname}`.trim() };
  }

  function normalizeStudentRecord(raw) {
    if (!raw) return null;
    const rawNo = raw.no !== undefined ? raw.no : raw.id;
    const no = normalizeStudentNo(rawNo);
    if (!no) return null;

    let name = cleanText(raw.name);
    let surname = cleanText(raw.surname);
    let fullName = cleanText(raw.fullName !== undefined ? raw.fullName : raw.ad);

    if (!fullName && (name || surname)) {
      fullName = `${name} ${surname}`.trim();
    }
    if (!fullName) return null;

    if (!name && fullName) {
      const split = splitFullName(fullName);
      name = split.name;
      surname = split.surname;
      fullName = split.fullName;
    }

    return {
      no,
      name,
      surname,
      fullName,
      gender: normalizeGender(raw.gender)
    };
  }

  function findMatchingStudentIndex(list, candidate) {
    const candNo = normalizeStudentNo(candidate.no);
    const candNameKey = normalizeNameKey(candidate.fullName);
    const candIsNum = isNumericNo(candNo);

    let idx = list.findIndex((s) => normalizeStudentNo(s.no) === candNo);
    if (idx !== -1) return idx;

    if (candNameKey) {
      idx = list.findIndex((s) => {
        if (normalizeNameKey(s.fullName) !== candNameKey) return false;
        return !candIsNum || !isNumericNo(s.no);
      });
    }
    return idx;
  }

  function mergeIntoStudentList(list, rawCandidate) {
    const clean = normalizeStudentRecord(rawCandidate);
    if (!clean) return { status: 'skip' };

    const idx = findMatchingStudentIndex(list, clean);
    if (idx >= 0) {
      const prev = list[idx];
      const prevNo = normalizeStudentNo(prev.no);
      const preferredNo = isNumericNo(prevNo)
        ? prevNo
        : (isNumericNo(clean.no) ? clean.no : prevNo);

      list[idx] = {
        no: preferredNo,
        name: prev.name || clean.name,
        surname: prev.surname || clean.surname,
        fullName: prev.fullName || clean.fullName,
        gender: prev.gender || clean.gender || ''
      };
      if (clean.name && clean.surname && (!prev.surname || prev.fullName === clean.fullName)) {
        list[idx].name = clean.name;
        list[idx].surname = clean.surname;
        list[idx].fullName = clean.fullName;
      }
      if (clean.gender) {
        list[idx].gender = clean.gender;
      }
      return { status: 'updated', student: list[idx] };
    }

    list.push(clean);
    return { status: 'added', student: clean };
  }

  function deduplicateStudents(list) {
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
      mergeIntoStudentList(out, item);
    }
    return out;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyRoster();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.classes || typeof parsed.classes !== 'object') {
        return createEmptyRoster();
      }
      let changed = false;
      Object.values(parsed.classes).forEach((clsObj) => {
        if (!clsObj || !Array.isArray(clsObj.students)) return;
        clsObj.students.forEach((s) => {
          if (!s || typeof s !== 'object') return;
          const norm = normalizeGender(s.gender);
          if ((s.gender || '') !== norm) {
            s.gender = norm;
            changed = true;
          }
        });
      });
      const result = {
        version: 1,
        updatedAt: parsed.updatedAt || null,
        source: parsed.source || '',
        classes: parsed.classes
      };
      if (changed) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(result)); } catch (_) {}
      }
      return result;
    } catch (_) {
      return createEmptyRoster();
    }
  }

  function notifyUpdated(updatedAt) {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cebirci-roster-updated', { detail: { updatedAt } }));
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'cebirci-roster-updated', updatedAt }, '*');
        }
      }
    } catch (_) {}
  }

  function save(roster, source) {
    const cleanClasses = {};
    const sortedNames = sortClassNames(Object.keys((roster && roster.classes) || {}));
    for (const clsName of sortedNames) {
      const clsObj = roster.classes[clsName];
      const students = deduplicateStudents(Array.isArray(clsObj && clsObj.students) ? clsObj.students : []);
      cleanClasses[clsName] = {
        grade: (clsObj && typeof clsObj.grade === 'number' && clsObj.grade > 0)
          ? clsObj.grade
          : extractGrade(clsName),
        students
      };
    }

    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      source: source || (roster && roster.source) || '',
      classes: cleanClasses
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    notifyUpdated(payload.updatedAt);
    return payload;
  }

  function clear() {
    localStorage.removeItem(STORAGE_KEY);
    notifyUpdated(new Date().toISOString());
  }

  function deleteClass(className) {
    const roster = load();
    if (roster.classes && roster.classes[className]) {
      delete roster.classes[className];
      save(roster, roster.source || 'shell');
    }
  }

  function groupClassesByGrade(classNames) {
    const sorted = sortClassNames(classNames || []);
    const map = new Map();
    for (const clsName of sorted) {
      const grade = extractGrade(clsName);
      if (!map.has(grade)) {
        map.set(grade, {
          grade,
          label: grade > 0 ? `${grade}. Sınıflar` : 'Diğer Şubeler',
          classes: []
        });
      }
      map.get(grade).classes.push(clsName);
    }
    const groups = Array.from(map.values());
    groups.sort((a, b) => {
      if (a.grade > 0 && b.grade > 0) return a.grade - b.grade;
      if (a.grade > 0 && b.grade === 0) return -1;
      if (a.grade === 0 && b.grade > 0) return 1;
      return 0;
    });
    return groups;
  }

  function createClass(className) {
    const norm = normalizeClassName(className);
    if (!norm) {
      return { ok: false, error: 'Geçerli bir şube adı girin (ör. 9/A).' };
    }
    const roster = load();
    if (roster.classes[norm]) {
      return { ok: false, exists: true, className: norm, error: `${norm} şubesi zaten mevcut.` };
    }
    roster.classes[norm] = {
      grade: extractGrade(norm),
      students: []
    };
    save(roster, 'shell');
    return { ok: true, className: norm };
  }

  function renameClass(oldName, newName, options) {
    const normNew = normalizeClassName(newName);
    if (!normNew) {
      return { ok: false, error: 'Geçerli bir şube adı girin (ör. 9/B).' };
    }
    const roster = load();
    if (!roster.classes[oldName]) {
      return { ok: false, error: 'Yeniden adlandırılacak şube bulunamadı.' };
    }
    if (oldName === normNew) {
      return { ok: true, className: normNew };
    }

    const oldStudents = Array.isArray(roster.classes[oldName].students)
      ? roster.classes[oldName].students
      : [];

    if (roster.classes[normNew]) {
      if (!(options && options.mergeIfExists)) {
        return {
          ok: false,
          exists: true,
          className: normNew,
          error: `${normNew} şubesi zaten mevcut.`
        };
      }
      const targetList = Array.isArray(roster.classes[normNew].students)
        ? roster.classes[normNew].students
        : [];
      for (const st of oldStudents) {
        const clean = normalizeStudentRecord(st);
        if (!clean) continue;
        const existing = targetList.find((x) => x.no === clean.no);
        if (existing) {
          existing.name = clean.name || existing.name;
          existing.surname = clean.surname || existing.surname;
          existing.fullName = clean.fullName || existing.fullName;
          if (clean.gender) existing.gender = clean.gender;
        } else {
          targetList.push(clean);
        }
      }
      roster.classes[normNew].students = targetList;
      delete roster.classes[oldName];
      save(roster, 'shell');
      return { ok: true, merged: true, className: normNew };
    }

    roster.classes[normNew] = {
      grade: extractGrade(normNew),
      students: oldStudents
    };
    delete roster.classes[oldName];
    save(roster, 'shell');
    return { ok: true, merged: false, className: normNew };
  }

  function addStudent(className, studentData) {
    const normCls = normalizeClassName(className);
    if (!normCls) {
      return { ok: false, error: 'Geçerli bir şube adı belirtin.' };
    }
    const clean = normalizeStudentRecord(studentData);
    if (!clean || !clean.no || !clean.fullName) {
      return { ok: false, error: 'Okul numarası ve ad soyad zorunludur.' };
    }

    const roster = load();
    if (!roster.classes[normCls]) {
      roster.classes[normCls] = {
        grade: extractGrade(normCls),
        students: []
      };
    }

    const list = roster.classes[normCls].students;
    if (list.some((s) => String(s.no).trim() === clean.no)) {
      return { ok: false, error: `${clean.no} okul numarası ${normCls} şubesinde zaten kayıtlı.` };
    }

    list.push(clean);
    save(roster, 'shell');
    return { ok: true, className: normCls, student: clean };
  }

  function updateStudent(className, oldNo, updatedData) {
    const roster = load();
    if (!roster.classes[className]) {
      return { ok: false, error: 'Şube bulunamadı.' };
    }
    const oldList = roster.classes[className].students || [];
    const oldNoStr = String(oldNo).trim();
    const idx = oldList.findIndex((s) => String(s.no).trim() === oldNoStr);
    if (idx === -1) {
      return { ok: false, error: 'Öğrenci bulunamadı.' };
    }

    const prev = oldList[idx];
    const targetClass = normalizeClassName((updatedData && updatedData.className) || className);
    if (!targetClass) {
      return { ok: false, error: 'Geçerli bir hedef şube adı girin.' };
    }

    const hasExplicitGender = updatedData && Object.prototype.hasOwnProperty.call(updatedData, 'gender');
    const clean = normalizeStudentRecord({
      no: updatedData && updatedData.no !== undefined ? updatedData.no : prev.no,
      name: updatedData && updatedData.name !== undefined ? updatedData.name : undefined,
      surname: updatedData && updatedData.surname !== undefined ? updatedData.surname : undefined,
      fullName: updatedData && updatedData.fullName !== undefined ? updatedData.fullName : prev.fullName,
      gender: hasExplicitGender ? updatedData.gender : prev.gender
    });

    if (!clean || !clean.no || !clean.fullName) {
      return { ok: false, error: 'Okul numarası ve ad soyad zorunludur.' };
    }

    if (targetClass !== className) {
      if (!roster.classes[targetClass]) {
        roster.classes[targetClass] = {
          grade: extractGrade(targetClass),
          students: []
        };
      }
      const targetList = roster.classes[targetClass].students;
      if (targetList.some((s) => String(s.no).trim() === clean.no)) {
        return { ok: false, error: `${clean.no} okul numarası ${targetClass} şubesinde zaten kayıtlı.` };
      }
      oldList.splice(idx, 1);
      targetList.push(clean);
      save(roster, 'shell');
      return { ok: true, moved: true, className: targetClass, student: clean };
    }

    if (clean.no !== oldNoStr && oldList.some((s, i) => i !== idx && String(s.no).trim() === clean.no)) {
      return { ok: false, error: `${clean.no} okul numarası bu şubede zaten kayıtlı.` };
    }

    oldList[idx] = clean;
    save(roster, 'shell');
    return { ok: true, moved: false, className: targetClass, student: clean };
  }

  function deleteStudent(className, no) {
    const roster = load();
    if (!roster.classes[className]) {
      return { ok: false, error: 'Şube bulunamadı.' };
    }
    const noStr = String(no).trim();
    const prevLen = roster.classes[className].students.length;
    roster.classes[className].students = roster.classes[className].students.filter(
      (s) => String(s.no).trim() !== noStr
    );
    if (roster.classes[className].students.length === prevLen) {
      return { ok: false, error: 'Öğrenci bulunamadı.' };
    }
    save(roster, 'shell');
    return { ok: true };
  }

  function moveStudent(fromClass, no, toClass) {
    const roster = load();
    const cls = roster.classes[fromClass];
    if (!cls) return { ok: false, error: 'Kaynak şube bulunamadı.' };
    const noStr = String(no).trim();
    const st = (cls.students || []).find((s) => String(s.no).trim() === noStr);
    if (!st) return { ok: false, error: 'Öğrenci bulunamadı.' };
    return updateStudent(fromClass, noStr, { ...st, className: toClass });
  }

  function getStats() {
    const roster = load();
    const classNames = sortClassNames(Object.keys(roster.classes || {}));
    let studentCount = 0;
    let femaleCount = 0;
    let maleCount = 0;

    for (const clsName of classNames) {
      const list = roster.classes[clsName]?.students || [];
      studentCount += list.length;
      for (const s of list) {
        if (s.gender === 'K') femaleCount++;
        else if (s.gender === 'E') maleCount++;
      }
    }

    return {
      classCount: classNames.length,
      studentCount,
      femaleCount,
      maleCount,
      updatedAt: roster.updatedAt,
      source: roster.source,
      classNames
    };
  }

  function parseRows(rows) {
    const parsedClasses = {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return { parsedClasses, classCount: 0, studentCount: 0 };
    }

    let clsName = null;
    let colNo = -1;
    let colName = -1;
    let colSur = -1;
    let colGen = -1;
    let currentClassList = [];
    let genericIndex = 1;
    let lastSeq = 0;
    let isGenericMode = false;

    const saveBuffer = () => {
      if (!clsName || currentClassList.length === 0) {
        currentClassList = [];
        return;
      }
      const normalizedCls = normalizeClassName(clsName);
      if (!parsedClasses[normalizedCls]) {
        parsedClasses[normalizedCls] = [];
      }
      for (const st of currentClassList) {
        mergeIntoStudentList(parsedClasses[normalizedCls], st);
      }
      currentClassList = [];
    };

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || r.length === 0) continue;

      const s = r.map((x) => (x !== null && x !== undefined ? String(x) : '')).join(' ').trim();
      if (!s) continue;

      const classMatch = s.match(/(\d{1,2})\s*\.\s*S[ıiI]n[ıiI]f\s*[\/-]?\s*([A-ZÇĞİÖŞÜ])/i);
      if (classMatch) {
        saveBuffer();
        clsName = `${parseInt(classMatch[1], 10)}/${classMatch[2].toLocaleUpperCase('tr-TR')}`;
        currentClassList = [];
        colNo = -1;
        colName = -1;
        colSur = -1;
        colGen = -1;
        isGenericMode = false;
        lastSeq = 0;
        continue;
      }

      const sLower = s.toLocaleLowerCase('tr-TR');
      const hasOgrNo = (sLower.includes('öğr') || sLower.includes('ogr')) && sLower.includes('no');
      const hasAdi = sLower.includes('adı') || sLower.includes('adi');

      if (hasOgrNo && hasAdi) {
        colNo = -1;
        colName = -1;
        colSur = -1;
        colGen = -1;
        r.forEach((c, idx) => {
          if (c === null || c === undefined) return;
          const cl = String(c).toLocaleLowerCase('tr-TR').trim();
          if (!cl) return;
          if ((cl.includes('öğr') || cl.includes('ogr')) && cl.includes('no')) {
            colNo = idx;
          } else if ((cl.includes('adı') || cl.includes('adi')) && !cl.includes('soyad')) {
            colName = idx;
          } else if (cl.includes('soyad')) {
            if ((cl.includes('adı') || cl.includes('adi')) && colName === -1) {
              colName = idx;
            } else {
              colSur = idx;
            }
          } else if (cl.includes('cinsiyet')) {
            colGen = idx;
          }
        });

        if (colSur === -1 && colName !== -1 && colNo !== -1 && i + 1 < rows.length) {
          for (let k = colName + 1; k < r.length; k++) {
            const nextVal = rows[i + 1] && rows[i + 1][k];
            const nextNo = rows[i + 1] && rows[i + 1][colNo];
            if (nextVal && nextNo !== undefined && !isNaN(parseFloat(nextNo))) {
              colSur = k;
              break;
            }
          }
        }
        continue;
      }

      if (colNo !== -1 && colName !== -1) {
        const rawNo = r[colNo];
        if (rawNo === undefined || rawNo === null || String(rawNo).trim() === '') continue;
        const cleanDigits = String(rawNo).replace(/\D/g, '');
        if (!cleanDigits || isNaN(parseFloat(rawNo))) continue;

        if (!clsName || isGenericMode) {
          const currentSeq = parseInt(r[0], 10);
          if (!isNaN(currentSeq)) {
            if (currentSeq < lastSeq) {
              saveBuffer();
              genericIndex++;
              currentClassList = [];
            }
            lastSeq = currentSeq;
          }
          clsName = `ŞUBE ${genericIndex}`;
          isGenericMode = true;
        }

        const namePart = r[colName] ? String(r[colName]).trim() : '';
        let surPart = (colSur !== -1 && r[colSur]) ? String(r[colSur]).trim() : '';

        if (!surPart && colSur === -1) {
          for (let k = colName + 1; k < r.length; k++) {
            if (k === colGen) continue;
            const cell = r[k] ? String(r[k]).trim() : '';
            if (cell.length > 1 && !/^\d+$/.test(cell) && !/^[KE]$/i.test(cell)) {
              surPart = cell;
              break;
            }
          }
        }

        const genderPart = (colGen !== -1 && r[colGen]) ? normalizeGender(r[colGen]) : '';
        const fullName = `${namePart} ${surPart}`.replace(/\s+/g, ' ').trim();

        if (fullName.length > 0) {
          currentClassList.push({
            no: cleanDigits,
            name: namePart,
            surname: surPart,
            fullName,
            gender: genderPart
          });
        }
      }
    }

    saveBuffer();

    const sortedKeys = sortClassNames(Object.keys(parsedClasses));
    const sortedMap = {};
    let studentCount = 0;
    for (const k of sortedKeys) {
      sortedMap[k] = parsedClasses[k];
      studentCount += parsedClasses[k].length;
    }

    return {
      parsedClasses: sortedMap,
      classCount: sortedKeys.length,
      studentCount
    };
  }

  function parseWorkbook(workbook) {
    if (!workbook || !Array.isArray(workbook.SheetNames)) {
      return { parsedClasses: {}, classCount: 0, studentCount: 0 };
    }
    const XLSXLib = typeof window !== 'undefined' ? window.XLSX : (typeof XLSX !== 'undefined' ? XLSX : null);
    if (!XLSXLib) {
      throw new Error('XLSX kütüphanesi yüklenmedi.');
    }

    const combined = {};
    for (const sheetName of workbook.SheetNames) {
      const rows = XLSXLib.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });
      const res = parseRows(rows);
      for (const clsName of Object.keys(res.parsedClasses)) {
        if (!combined[clsName]) combined[clsName] = [];
        for (const st of res.parsedClasses[clsName]) {
          mergeIntoStudentList(combined[clsName], st);
        }
      }
    }

    const sortedKeys = sortClassNames(Object.keys(combined));
    const sortedMap = {};
    let studentCount = 0;
    for (const k of sortedKeys) {
      sortedMap[k] = combined[k];
      studentCount += combined[k].length;
    }

    return {
      parsedClasses: sortedMap,
      classCount: sortedKeys.length,
      studentCount
    };
  }

  function parseArrayBuffer(arrayBuffer) {
    const XLSXLib = typeof window !== 'undefined' ? window.XLSX : (typeof XLSX !== 'undefined' ? XLSX : null);
    if (!XLSXLib) {
      throw new Error('XLSX kütüphanesi yüklenmedi.');
    }
    const wb = XLSXLib.read(arrayBuffer, { type: 'array' });
    return parseWorkbook(wb);
  }

  function mergeParsedClasses(parsedClasses, source) {
    if (!parsedClasses || typeof parsedClasses !== 'object') {
      return { classCount: 0, added: 0, updated: 0, totalClasses: 0, totalStudents: 0 };
    }

    const roster = load();
    let added = 0;
    let updated = 0;
    let touchedClasses = 0;

    for (const rawCls of Object.keys(parsedClasses)) {
      const clsName = normalizeClassName(rawCls);
      const incomingRaw = parsedClasses[rawCls];
      const incomingList = Array.isArray(incomingRaw)
        ? incomingRaw
        : (incomingRaw && Array.isArray(incomingRaw.students) ? incomingRaw.students : []);
      if (!clsName || incomingList.length === 0) continue;

      if (!roster.classes[clsName]) {
        roster.classes[clsName] = {
          grade: extractGrade(clsName),
          students: []
        };
      }
      const targetList = roster.classes[clsName].students;
      let classTouched = false;

      for (const item of incomingList) {
        const res = mergeIntoStudentList(targetList, item);
        if (res.status === 'added') {
          added++;
          classTouched = true;
        } else if (res.status === 'updated') {
          updated++;
          classTouched = true;
        }
      }

      if (classTouched) touchedClasses++;
    }

    const saved = save(roster, source || 'unknown');
    const stats = getStats();
    return {
      classCount: touchedClasses,
      added,
      updated,
      totalClasses: stats.classCount,
      totalStudents: stats.studentCount,
      roster: saved
    };
  }

  function openExistingIndexedDb(dbName) {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(dbName);
        let createdEmpty = false;
        req.onupgradeneeded = function () {
          createdEmpty = true;
        };
        req.onsuccess = function () {
          const db = req.result;
          if (createdEmpty && db.objectStoreNames.length === 0) {
            db.close();
            try { indexedDB.deleteDatabase(dbName); } catch (_) {}
            resolve(null);
            return;
          }
          resolve(db);
        };
        req.onerror = function () {
          resolve(null);
        };
      } catch (_) {
        resolve(null);
      }
    });
  }

  function readStoreRecords(db, storeName) {
    return new Promise((resolve) => {
      try {
        if (!db.objectStoreNames.contains(storeName)) {
          resolve([]);
          return;
        }
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const records = [];
        const req = store.openCursor();
        req.onsuccess = function (e) {
          const cursor = e.target.result;
          if (cursor) {
            records.push({ key: cursor.key, value: cursor.value });
            cursor.continue();
          } else {
            resolve(records);
          }
        };
        req.onerror = function () {
          resolve([]);
        };
      } catch (_) {
        resolve([]);
      }
    });
  }

  async function seedFromExistingApps(force) {
    try {
      const currentStats = getStats();
      if (!force && currentStats.studentCount > 0) {
        return { seeded: false, ...currentStats };
      }

      const collected = {};
      const pushStudent = (clsName, st) => {
        const normCls = normalizeClassName(clsName);
        if (!normCls || /\(Örnek\)/i.test(normCls)) return;
        if (!collected[normCls]) collected[normCls] = [];
        mergeIntoStudentList(collected[normCls], st);
      };

      // 1. Kelebek localStorage
      try {
        const kRaw = localStorage.getItem('kelebekDB_v6_27');
        if (kRaw) {
          const k = JSON.parse(kRaw);
          if (k && Array.isArray(k.allStudents)) {
            for (const s of k.allStudents) {
              pushStudent(s.fullClass, {
                no: s.id,
                name: s.name,
                surname: s.surname,
                fullName: `${s.name || ''} ${s.surname || ''}`.trim(),
                gender: s.gender
              });
            }
          }
        }
      } catch (_) {}

      // 2. Analiz IndexedDB
      try {
        const aDb = await openExistingIndexedDb('CebirciAnalizDB');
        if (aDb) {
          try {
            const recs = await readStoreRecords(aDb, 'active_data');
            const current = recs.find((r) => r.key === 'current');
            const classes = current && current.value && current.value.data && current.value.data.classes;
            if (classes && typeof classes === 'object') {
              for (const clsName of Object.keys(classes)) {
                if (/\(Örnek\)/i.test(clsName)) continue;
                const list = classes[clsName] && classes[clsName].students;
                if (Array.isArray(list)) {
                  for (const s of list) {
                    pushStudent(clsName, { no: s.no, fullName: s.name });
                  }
                }
              }
            }
          } finally {
            aDb.close();
          }
        }
      } catch (_) {}

      if (Object.keys(collected).length === 0) {
        return { seeded: false, ...getStats() };
      }

      const res = mergeParsedClasses(collected, 'backup-seed');
      return { seeded: true, ...res };
    } catch (_) {
      return { seeded: false, classCount: 0, studentCount: 0 };
    }
  }

  function ensurePickerStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('cebirci-roster-picker-style')) return;

    const style = document.createElement('style');
    style.id = 'cebirci-roster-picker-style';
    style.textContent = `
      .crp-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483647 !important;
        background: rgba(15, 23, 42, 0.58);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .crp-card {
        width: min(640px, 100%);
        max-height: 88vh;
        background: #ffffff;
        color: #0f172a;
        border-radius: 16px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .crp-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 16px 20px;
        border-bottom: 1px solid #e2e8f0;
        background: #f8fafc;
      }
      .crp-title {
        margin: 0;
        font-size: 16.5px;
        font-weight: 700;
        color: #0f172a;
      }
      .crp-sub {
        margin: 4px 0 0;
        font-size: 12.5px;
        color: #475569;
      }
      .crp-close {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }
      .crp-close:hover { background: #f1f5f9; }
      .crp-body {
        padding: 16px 20px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .crp-filters {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .crp-pill {
        padding: 6px 11px;
        border-radius: 999px;
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #1e293b;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .crp-pill:hover { background: #e2e8f0; }
      .crp-pill.is-primary {
        background: #eff6ff;
        border-color: #93c5fd;
        color: #1d4ed8;
      }
      .crp-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 8px;
      }
      .crp-groups {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .crp-group-title {
        font-size: 12px;
        font-weight: 700;
        color: #475569;
        margin: 0 0 6px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .crp-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 12px;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        background: #ffffff;
        cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease;
        user-select: none;
      }
      .crp-item:hover { border-color: #93c5fd; background: #f8fafc; }
      .crp-item.is-selected {
        border-color: #2563eb;
        background: #eff6ff;
      }
      .crp-item input[type="checkbox"] {
        appearance: auto !important;
        -webkit-appearance: auto !important;
        width: 17px !important;
        height: 17px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: initial !important;
        background: initial !important;
        background-image: none !important;
        accent-color: #2563eb;
        cursor: pointer;
        flex-shrink: 0;
      }
      .crp-item-info {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
      }
      .crp-item-name {
        font-size: 13.5px;
        font-weight: 700;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .crp-item-count {
        font-size: 11.5px;
        color: #64748b;
      }
      .crp-badge {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 999px;
        background: #dcfce7;
        color: #166534;
      }
      .crp-note {
        font-size: 12px;
        color: #475569;
        background: #f1f5f9;
        border-radius: 8px;
        padding: 9px 12px;
      }
      .crp-empty {
        text-align: center;
        padding: 26px 12px;
        color: #475569;
        font-size: 13.5px;
        background: #f8fafc;
        border-radius: 10px;
        border: 1px dashed #cbd5e1;
      }
      .crp-foot {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding: 12px 20px;
        border-top: 1px solid #e2e8f0;
        background: #f8fafc;
      }
      .crp-btn {
        padding: 9px 16px;
        border-radius: 9px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #1e293b;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }
      .crp-btn:hover { background: #f1f5f9; }
      .crp-btn-confirm {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
      }
      .crp-btn-confirm:hover { background: #1d4ed8; }
      .crp-btn-confirm:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    `;
    document.head.appendChild(style);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openPickerModal(options) {
    const opts = options || {};
    ensurePickerStyles();

    const roster = load();
    const classNames = sortClassNames(
      Object.keys(roster.classes || {}).filter((c) => (roster.classes[c]?.students || []).length > 0)
    );
    const existingSet = new Set(Array.isArray(opts.existingClassNames) ? opts.existingClassNames : []);
    const selectedSet = new Set(opts.defaultSelectAll ? classNames : []);

    const overlay = document.createElement('div');
    overlay.className = 'crp-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const grades = Array.from(
      new Set(
        classNames
          .map((c) => extractGrade(c))
          .filter((g) => g > 0)
      )
    ).sort((a, b) => a - b);

    const subtitle = opts.subtitle || 'Ortak öğrenci havuzundan aktarmak istediğiniz şubeleri seçin.';
    const confirmBase = opts.confirmLabel || 'Aktar';

    overlay.innerHTML = `
      <div class="crp-card">
        <div class="crp-head">
          <div>
            <h3 class="crp-title">${escapeHtml(opts.title || 'Ortak Havuzdan Aktar')}</h3>
            <p class="crp-sub">${escapeHtml(subtitle)}</p>
          </div>
          <button type="button" class="crp-close" aria-label="Kapat">✕</button>
        </div>
        <div class="crp-body">
          ${classNames.length === 0 ? `
            <div class="crp-empty">
              Ortak öğrenci havuzunda henüz kayıtlı şube bulunmuyor.<br>
              Üst çubuktaki <b>Öğrenci Havuzu</b> penceresinden veya doğrudan buradan bir e-Okul Excel listesi yükleyebilirsiniz.
            </div>
          ` : `
            <div class="crp-filters">
              <button type="button" class="crp-pill is-primary" data-action="all">Tümünü Seç</button>
              <button type="button" class="crp-pill" data-action="none">Seçimi Temizle</button>
              ${grades.map((g) => `<button type="button" class="crp-pill" data-grade="${g}">${g}. Sınıflar</button>`).join('')}
            </div>
            <div class="crp-groups"></div>
            <div class="crp-note">
              Mevcut puan, salon ve düzen ayarlarınız korunur; öğrenci listesi okul numarasına göre birleştirilir.
            </div>
          `}
        </div>
        <div class="crp-foot">
          <button type="button" class="crp-btn" data-action="cancel">Vazgeç</button>
          ${classNames.length > 0 ? `<button type="button" class="crp-btn crp-btn-confirm" data-action="confirm"></button>` : ''}
        </div>
      </div>
    `;

    const close = () => {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKeyDown);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector('.crp-close')?.addEventListener('click', close);
    overlay.querySelector('[data-action="cancel"]')?.addEventListener('click', close);

    const gridEl = overlay.querySelector('.crp-groups');
    const confirmBtn = overlay.querySelector('[data-action="confirm"]');

    const updateConfirmState = () => {
      if (!confirmBtn) return;
      let totalSelStudents = 0;
      selectedSet.forEach((cls) => {
        totalSelStudents += (roster.classes[cls]?.students || []).length;
      });
      confirmBtn.disabled = selectedSet.size === 0;
      confirmBtn.textContent = selectedSet.size > 0
        ? `${confirmBase} (${selectedSet.size} sınıf · ${totalSelStudents} öğrenci)`
        : `${confirmBase} (0 sınıf)`;
    };

    const renderGrid = () => {
      if (!gridEl) return;
      gridEl.innerHTML = '';
      const groups = groupClassesByGrade(classNames);
      groups.forEach((grp) => {
        const groupWrap = document.createElement('div');
        groupWrap.innerHTML = `<div class="crp-group-title">${escapeHtml(grp.label)}</div><div class="crp-grid"></div>`;
        const subGrid = groupWrap.querySelector('.crp-grid');
        grp.classes.forEach((clsName) => {
          const list = roster.classes[clsName]?.students || [];
          const isChecked = selectedSet.has(clsName);
          const isExisting = existingSet.has(clsName);

          const label = document.createElement('label');
          label.className = `crp-item${isChecked ? ' is-selected' : ''}`;
          label.innerHTML = `
            <input type="checkbox" ${isChecked ? 'checked' : ''}>
            <div class="crp-item-info">
              <span class="crp-item-name">
                ${escapeHtml(clsName)}
                ${isExisting ? '<span class="crp-badge">Mevcut</span>' : ''}
              </span>
              <span class="crp-item-count">${list.length} öğrenci</span>
            </div>
          `;
          const cb = label.querySelector('input');
          cb.addEventListener('change', () => {
            if (cb.checked) selectedSet.add(clsName);
            else selectedSet.delete(clsName);
            label.classList.toggle('is-selected', cb.checked);
            updateConfirmState();
          });
          subGrid.appendChild(label);
        });
        gridEl.appendChild(groupWrap);
      });
      updateConfirmState();
    };

    if (classNames.length > 0) {
      renderGrid();

      overlay.querySelector('[data-action="all"]')?.addEventListener('click', () => {
        classNames.forEach((c) => selectedSet.add(c));
        renderGrid();
      });
      overlay.querySelector('[data-action="none"]')?.addEventListener('click', () => {
        selectedSet.clear();
        renderGrid();
      });
      overlay.querySelectorAll('[data-grade]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const g = parseInt(btn.dataset.grade, 10);
          classNames.forEach((c) => {
            if (extractGrade(c) === g) selectedSet.add(c);
          });
          renderGrid();
        });
      });

      confirmBtn?.addEventListener('click', async () => {
        if (selectedSet.size === 0) return;
        const selectedMap = {};
        sortClassNames(Array.from(selectedSet)).forEach((clsName) => {
          const clsObj = roster.classes[clsName];
          if (clsObj) {
            selectedMap[clsName] = {
              grade: clsObj.grade || extractGrade(clsName),
              students: (clsObj.students || []).map((s) => ({ ...s }))
            };
          }
        });
        close();
        if (typeof opts.onConfirm === 'function') {
          await opts.onConfirm(selectedMap);
        }
      });
    }

    document.body.appendChild(overlay);
  }

  window.CebirciRoster = {
    STORAGE_KEY,
    load,
    save,
    clear,
    deleteClass,
    groupClassesByGrade,
    createClass,
    renameClass,
    addStudent,
    updateStudent,
    deleteStudent,
    moveStudent,
    getStats,
    sortClassNames,
    normalizeClassName,
    normalizeGender,
    splitFullName,
    parseRows,
    parseWorkbook,
    parseArrayBuffer,
    mergeParsedClasses,
    seedFromExistingApps,
    openPickerModal
  };
})();
