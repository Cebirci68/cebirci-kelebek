(function () {
  const STORAGE_KEY = 'cebirci_school_pool_v1';

  const MEB_PRESETS = [
    {
      id: 'ortaokul-zorunlu',
      title: 'Ortaokul (5–8) Zorunlu Dersler',
      shortTitle: 'Ortaokul Zorunlu',
      badge: '5–8. Sınıf',
      description: '2025–2027 güncel TTKB & Maarif Modeli ortak zorunlu ortaokul dersleri.',
      groups: [
        {
          name: 'Ortak Zorunlu Dersler',
          courses: [
            { name: 'Türkçe', grades: ['5', '6', '7', '8'] },
            { name: 'Matematik', grades: ['5', '6', '7', '8'] },
            { name: 'Fen Bilimleri', grades: ['5', '6', '7', '8'] },
            { name: 'Sosyal Bilgiler', grades: ['5', '6', '7'] },
            { name: 'T.C. İnkılap Tarihi ve Atatürkçülük', grades: ['8'] },
            { name: 'Yabancı Dil (İngilizce)', grades: ['5', '6', '7', '8'] },
            { name: 'Din Kültürü ve Ahlak Bilgisi', grades: ['5', '6', '7', '8'] },
            { name: 'Bilişim Teknolojileri ve Yazılım', grades: ['5', '6'] },
            { name: 'Teknoloji ve Tasarım', grades: ['7', '8'] },
            { name: 'Görsel Sanatlar', grades: ['5', '6', '7', '8'] },
            { name: 'Müzik', grades: ['5', '6', '7', '8'] },
            { name: 'Beden Eğitimi ve Spor', grades: ['5', '6', '7', '8'] }
          ]
        }
      ]
    },
    {
      id: 'iho-zorunlu',
      title: 'İmam Hatip Ortaokulu Ek Zorunlu Dersler',
      shortTitle: 'İHO Ek Dersler',
      badge: '5–8. Sınıf',
      description: 'İmam Hatip Ortaokullarında okutulan ek zorunlu dersler.',
      groups: [
        {
          name: 'İHO Ek Zorunlu Dersler',
          courses: [
            { name: "Kur'an-ı Kerim", grades: ['5', '6', '7', '8'] },
            { name: 'Arapça', grades: ['5', '6', '7', '8'] },
            { name: 'Peygamberimizin Hayatı', grades: ['5', '6', '7', '8'] },
            { name: 'Temel Dinî Bilgiler', grades: ['5', '6', '7', '8'] }
          ]
        }
      ]
    },
    {
      id: 'ortaokul-secmeli',
      title: 'Ortaokul (5–8) Seçmeli Dersler',
      shortTitle: 'Ortaokul Seçmeli',
      badge: '5–8. Sınıf',
      description: '3 ana grup altında güncel ortaokul seçmeli ders listesi.',
      groups: [
        {
          name: 'İnsan, Toplum ve Bilim Grubu',
          courses: [
            { name: 'Matematik Uygulamaları', grades: ['5', '6', '7', '8'] },
            { name: 'Bilim Uygulamaları', grades: ['5', '6', '7', '8'] },
            { name: 'Çevre Eğitimi ve İklim Değişikliği', grades: ['5', '6', '7', '8'] },
            { name: 'Hukuk ve Adalet', grades: ['5', '6', '7', '8'] },
            { name: 'Medya Okuryazarlığı', grades: ['5', '6', '7', '8'] },
            { name: 'Düşünme Eğitimi', grades: ['5', '6', '7', '8'] },
            { name: 'Bilişim Teknolojileri ve Yazılım (S)', grades: ['7', '8'] },
            { name: 'Robotik Kodlama', grades: ['5', '6', '7', '8'] },
            { name: 'Yapay Zekâ Uygulamaları', grades: ['5', '6', '7', '8'] },
            { name: 'Türk Sosyal Hayatında Aile', grades: ['5', '6', '7', '8'] },
            { name: 'Okuma Becerileri', grades: ['5', '6', '7', '8'] },
            { name: 'Yazarlık ve Yazma Becerileri', grades: ['5', '6', '7', '8'] },
            { name: 'Yaşayan Diller ve Lehçeler', grades: ['5', '6', '7', '8'] },
            { name: 'Seçmeli Yabancı Dil', grades: ['5', '6', '7', '8'] },
            { name: 'Halk Kültürü', grades: ['5', '6', '7', '8'] },
            { name: 'Zekâ Oyunları', grades: ['5', '6', '7', '8'] },
            { name: 'Afet Bilinci', grades: ['5', '6', '7', '8'] }
          ]
        },
        {
          name: 'Din, Ahlak ve Değer Grubu',
          courses: [
            { name: "Kur'an-ı Kerim", grades: ['5', '6', '7', '8'] },
            { name: 'Peygamberimizin Hayatı', grades: ['5', '6', '7', '8'] },
            { name: 'Temel Dinî Bilgiler', grades: ['5', '6', '7', '8'] },
            { name: 'Ahlak ve Yurttaşlık Eğitimi', grades: ['5', '6', '7', '8'] },
            { name: 'Kültür ve Medeniyetimize Yön Verenler', grades: ['5', '6', '7', '8'] }
          ]
        },
        {
          name: 'Kültür, Sanat ve Spor Grubu',
          courses: [
            { name: 'Görgü Kuralları ve Nezaket', grades: ['5', '6', '7', '8'] },
            { name: 'Drama', grades: ['5', '6', '7', '8'] },
            { name: 'Masal ve Destanlarımız', grades: ['5', '6', '7', '8'] },
            { name: 'Geleneksel Sanatlar', grades: ['5', '6', '7', '8'] },
            { name: 'Spor ve Fiziki Etkinlikler', grades: ['5', '6', '7', '8'] },
            { name: 'Şehrimiz', grades: ['5', '6', '7', '8'] },
            { name: 'Seçmeli Görsel Sanatlar', grades: ['5', '6', '7', '8'] },
            { name: 'Seçmeli Müzik', grades: ['5', '6', '7', '8'] }
          ]
        }
      ]
    },
    {
      id: 'lise-zorunlu',
      title: 'Lise / Anadolu Lisesi (9–12) Zorunlu Dersler',
      shortTitle: 'Lise Zorunlu',
      badge: '9–12. Sınıf',
      description: '2025–2027 güncel Anadolu Lisesi ortak zorunlu ders çizelgesi.',
      groups: [
        {
          name: 'Ortak Zorunlu Dersler',
          courses: [
            { name: 'Türk Dili ve Edebiyatı', grades: ['9', '10', '11', '12'] },
            { name: 'Matematik', grades: ['9', '10'] },
            { name: 'Fizik', grades: ['9', '10'] },
            { name: 'Kimya', grades: ['9', '10'] },
            { name: 'Biyoloji', grades: ['9', '10'] },
            { name: 'Tarih', grades: ['9', '10'] },
            { name: 'Coğrafya', grades: ['9', '10'] },
            { name: 'T.C. İnkılap Tarihi ve Atatürkçülük', grades: ['12'] },
            { name: 'Felsefe', grades: ['10', '11'] },
            { name: 'Din Kültürü ve Ahlak Bilgisi', grades: ['9', '10', '11', '12'] },
            { name: 'Birinci Yabancı Dil (İngilizce)', grades: ['9', '10', '11', '12'] },
            { name: 'İkinci Yabancı Dil (Almanca vb.)', grades: ['9', '10', '11'] },
            { name: 'Sağlık Bilgisi ve Trafik Kültürü', grades: ['9'] },
            { name: 'Beden Eğitimi ve Spor', grades: ['9', '10', '11', '12'] },
            { name: 'Görsel Sanatlar / Müzik', grades: ['9', '10', '11', '12'] }
          ]
        }
      ]
    },
    {
      id: 'lise-secmeli',
      title: 'Lise (9–12) Seçmeli ve Alan Dersleri',
      shortTitle: 'Lise Seçmeli / Alan',
      badge: '9–12. Sınıf',
      description: 'Akademik, sosyal bilimler, teknoloji, değerler ve sanat seçmeli dersleri.',
      groups: [
        {
          name: 'Akademik / Alan Dersleri',
          courses: [
            { name: 'Seçmeli Matematik', grades: ['11', '12'] },
            { name: 'Temel Matematik', grades: ['11', '12'] },
            { name: 'Seçmeli Fizik', grades: ['11', '12'] },
            { name: 'Seçmeli Kimya', grades: ['11', '12'] },
            { name: 'Seçmeli Biyoloji', grades: ['11', '12'] },
            { name: 'Seçmeli Türk Dili ve Edebiyatı', grades: ['11', '12'] },
            { name: 'Seçmeli Tarih', grades: ['11'] },
            { name: 'Çağdaş Türk ve Dünya Tarihi', grades: ['12'] },
            { name: 'Seçmeli Coğrafya', grades: ['11', '12'] },
            { name: 'Seçmeli Birinci Yabancı Dil', grades: ['11', '12'] },
            { name: 'Seçmeli İkinci Yabancı Dil', grades: ['9', '10', '11', '12'] }
          ]
        },
        {
          name: 'Felsefe Grubu ve Sosyal Bilimler',
          courses: [
            { name: 'Psikoloji', grades: ['11', '12'] },
            { name: 'Sosyoloji', grades: ['11', '12'] },
            { name: 'Mantık', grades: ['11', '12'] },
            { name: 'Türk Kültür ve Medeniyet Tarihi', grades: ['11', '12'] },
            { name: 'Demokrasi ve İnsan Hakları', grades: ['10', '11', '12'] },
            { name: 'Osmanlı Türkçesi', grades: ['10', '11', '12'] },
            { name: 'Diksiyon ve Hitabet', grades: ['9', '10', '11', '12'] },
            { name: 'Ekonomi', grades: ['10', '11', '12'] },
            { name: 'İşletme', grades: ['10', '11', '12'] },
            { name: 'Girişimcilik', grades: ['10', '11', '12'] },
            { name: 'Türk Sosyal Hayatında Aile', grades: ['9', '10', '11', '12'] },
            { name: 'Sosyal Bilim Çalışmaları', grades: ['9', '10', '11', '12'] },
            { name: 'Metin Tahlilleri', grades: ['11', '12'] }
          ]
        },
        {
          name: 'Bilim, Teknoloji ve Uygulama',
          courses: [
            { name: 'Astronomi ve Uzay Bilimleri', grades: ['10', '11', '12'] },
            { name: 'Bilgisayar Bilimi', grades: ['9', '10', '11', '12'] },
            { name: 'Yapay Zekâ Uygulamaları', grades: ['9', '10', '11', '12'] },
            { name: 'Robotik ve Kodlama', grades: ['9', '10', '11', '12'] },
            { name: 'Proje Tasarımı ve Uygulamaları', grades: ['9', '10', '11', '12'] },
            { name: 'Çevre Eğitimi ve İklim Değişikliği', grades: ['9', '10', '11', '12'] },
            { name: 'Afet Bilinci', grades: ['9', '10', '11', '12'] }
          ]
        },
        {
          name: 'Din, Ahlak ve Değer Grubu',
          courses: [
            { name: "Kur'an-ı Kerim", grades: ['9', '10', '11', '12'] },
            { name: 'Peygamberimizin Hayatı', grades: ['9', '10', '11', '12'] },
            { name: 'Temel Dinî Bilgiler', grades: ['9', '10', '11', '12'] },
            { name: 'İslam Kültür ve Medeniyeti', grades: ['10', '11', '12'] },
            { name: 'İslam Bilim Tarihi', grades: ['10', '11', '12'] }
          ]
        },
        {
          name: 'Kültür, Sanat ve Spor',
          courses: [
            { name: 'Adabımuaşeret', grades: ['9', '10', '11', '12'] },
            { name: 'Sanat Tarihi', grades: ['10', '11', '12'] },
            { name: 'Seçmeli Görsel Sanatlar', grades: ['9', '10', '11', '12'] },
            { name: 'Seçmeli Müzik', grades: ['9', '10', '11', '12'] },
            { name: 'Seçmeli Beden Eğitimi ve Spor', grades: ['9', '10', '11', '12'] }
          ]
        }
      ]
    }
  ];

  function createEmptyPool() {
    return {
      version: 1,
      updatedAt: null,
      teachers: [],
      courses: []
    };
  }

  function cleanText(raw) {
    if (raw === undefined || raw === null) return '';
    return String(raw)
      .replace(/[\u00a0\u200b\ufeff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeKey(raw) {
    return cleanText(raw).toLocaleLowerCase('tr-TR');
  }

  function naturalCompareTr(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'tr-TR', { numeric: true });
  }

  function extractGradeKey(clsName) {
    const m = String(clsName || '').match(/\d+/);
    return m ? String(parseInt(m[0], 10)) : 'Diğer';
  }

  function sortGradeList(grades) {
    const set = new Set();
    (Array.isArray(grades) ? grades : []).forEach((g) => {
      const s = cleanText(g);
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => {
      const na = parseInt(a, 10);
      const nb = parseInt(b, 10);
      const aNum = !isNaN(na);
      const bNum = !isNaN(nb);
      if (aNum && bNum) return na - nb;
      if (aNum) return -1;
      if (bNum) return 1;
      return naturalCompareTr(a, b);
    });
  }

  function sortClassList(classes) {
    const seen = new Map();
    (Array.isArray(classes) ? classes : []).forEach((c) => {
      const clean = cleanText(c);
      if (!clean) return;
      const key = normalizeKey(clean);
      if (!seen.has(key)) seen.set(key, clean);
    });
    return Array.from(seen.values()).sort(naturalCompareTr);
  }

  function normalizeTeacher(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const name = cleanText(raw);
      return name ? { name, branch: '' } : null;
    }
    if (typeof raw === 'object') {
      const name = cleanText(raw.name || raw.fullName || raw.adSoyad || '');
      if (!name) return null;
      const branch = cleanText(raw.branch || raw.brans || raw.alan || '');
      return { name, branch };
    }
    return null;
  }

  function deduplicateTeachers(list) {
    const map = new Map();
    (Array.isArray(list) ? list : []).forEach((item) => {
      const norm = normalizeTeacher(item);
      if (!norm) return;
      const key = normalizeKey(norm.name);
      if (map.has(key)) {
        const prev = map.get(key);
        if (!prev.branch && norm.branch) {
          prev.branch = norm.branch;
        }
      } else {
        map.set(key, norm);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr-TR'));
  }

  function normalizeCourse(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const name = cleanText(raw);
      return name ? { name, grades: [], classes: [] } : null;
    }
    if (typeof raw === 'object') {
      const name = cleanText(raw.name || '');
      if (!name) return null;
      return {
        name,
        grades: sortGradeList(raw.grades),
        classes: sortClassList(raw.classes)
      };
    }
    return null;
  }

  function deduplicateCourses(list, mergeExisting) {
    const map = new Map();
    (Array.isArray(list) ? list : []).forEach((item) => {
      const norm = normalizeCourse(item);
      if (!norm) return;
      const key = normalizeKey(norm.name);
      if (map.has(key)) {
        if (mergeExisting) {
          const prev = map.get(key);
          // Eğer mevcut veya yeni ders "Tüm Sınıflar" (ikiside boş) değilse birleştir
          const prevAll = prev.grades.length === 0 && prev.classes.length === 0;
          const nextAll = norm.grades.length === 0 && norm.classes.length === 0;
          if (!prevAll && !nextAll) {
            prev.grades = sortGradeList([...prev.grades, ...norm.grades]);
            prev.classes = sortClassList([...prev.classes, ...norm.classes]);
          }
        }
      } else {
        map.set(key, norm);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr-TR'));
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyPool();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createEmptyPool();
      return {
        version: 1,
        updatedAt: parsed.updatedAt || null,
        teachers: deduplicateTeachers(parsed.teachers),
        courses: deduplicateCourses(parsed.courses, false)
      };
    } catch (_) {
      return createEmptyPool();
    }
  }

  function notifyUpdated(updatedAt) {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cebirci-school-pool-updated', { detail: { updatedAt } }));
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'cebirci-school-pool-updated', updatedAt }, '*');
        }
      }
    } catch (_) {}
  }

  function save(pool) {
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      teachers: deduplicateTeachers(pool && pool.teachers),
      courses: deduplicateCourses(pool && pool.courses, false)
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    notifyUpdated(payload.updatedAt);
    return payload;
  }

  function getStats() {
    const pool = load();
    return {
      teacherCount: pool.teachers.length,
      courseCount: pool.courses.length,
      totalCount: pool.teachers.length + pool.courses.length
    };
  }

  // --- ÖĞRETMEN İŞLEMLERİ ---
  function addTeachers(rawList) {
    const pool = load();
    const beforeMap = new Map(pool.teachers.map((t) => [normalizeKey(t.name), t]));
    let added = 0;
    let updated = 0;

    (Array.isArray(rawList) ? rawList : []).forEach((item) => {
      const norm = normalizeTeacher(item);
      if (!norm) return;
      const key = normalizeKey(norm.name);
      if (beforeMap.has(key)) {
        const existing = beforeMap.get(key);
        if (norm.branch && existing.branch !== norm.branch) {
          existing.branch = norm.branch;
          updated++;
        }
      } else {
        beforeMap.set(key, norm);
        added++;
      }
    });

    pool.teachers = Array.from(beforeMap.values());
    const saved = save(pool);
    return { ok: true, added, updated, total: saved.teachers.length };
  }

  function addTeacher(name, branch) {
    const norm = normalizeTeacher({ name, branch });
    if (!norm) return { ok: false, error: 'Öğretmen adı boş olamaz.' };
    const pool = load();
    const key = normalizeKey(norm.name);
    const existing = pool.teachers.find((t) => normalizeKey(t.name) === key);
    if (existing) {
      if (norm.branch && existing.branch !== norm.branch) {
        existing.branch = norm.branch;
        save(pool);
        return { ok: true, updated: true, teacher: existing };
      }
      return { ok: false, exists: true, error: `"${existing.name}" listede zaten kayıtlı.` };
    }
    pool.teachers.push(norm);
    save(pool);
    return { ok: true, added: true, teacher: norm };
  }

  function updateTeacher(oldName, newName, newBranch) {
    const cleanNew = cleanText(newName);
    if (!cleanNew) return { ok: false, error: 'Öğretmen adı boş olamaz.' };
    const pool = load();
    const oldKey = normalizeKey(oldName);
    const newKey = normalizeKey(cleanNew);
    const idx = pool.teachers.findIndex((t) => normalizeKey(t.name) === oldKey);
    if (idx === -1) return { ok: false, error: 'Öğretmen bulunamadı.' };
    const conflict = pool.teachers.findIndex((t, i) => i !== idx && normalizeKey(t.name) === newKey);
    if (conflict !== -1) return { ok: false, error: `"${cleanNew}" adında başka bir öğretmen zaten kayıtlı.` };
    pool.teachers[idx] = { name: cleanNew, branch: cleanText(newBranch) };
    save(pool);
    return { ok: true, teacher: pool.teachers[idx] };
  }

  function deleteTeacher(name) {
    const pool = load();
    const key = normalizeKey(name);
    const before = pool.teachers.length;
    pool.teachers = pool.teachers.filter((t) => normalizeKey(t.name) !== key);
    if (pool.teachers.length === before) return { ok: false };
    save(pool);
    return { ok: true };
  }

  function clearTeachers() {
    const pool = load();
    pool.teachers = [];
    save(pool);
    return { ok: true };
  }

  function isLikelyTeacherHeader(cols) {
    const joined = cols.map((c) => normalizeKey(c)).join(' ');
    return (
      /\b(ad[ıi]?\s*soyad[ıi]?|öğretmen|ogretmen|gözetmen|gozetmen|personel)\b/.test(joined) &&
      (cols.length <= 4)
    );
  }

  function parseTeachersText(rawText) {
    const lines = String(rawText || '').split(/\r?\n/);
    const teachers = [];
    let skipped = 0;

    for (const rawLine of lines) {
      const line = cleanText(rawLine);
      if (!line) continue;

      let cols;
      if (rawLine.includes('\t')) {
        cols = rawLine.split('\t').map(cleanText).filter((_, i, arr) => i < arr.length);
        // Baştaki sıra numarasını atla (örn: 1 | Ahmet Yılmaz | Matematik)
        if (cols.length >= 2 && /^\d+\.?$/.test(cols[0])) {
          cols = cols.slice(1);
        }
        cols = cols.filter(Boolean);
        if (cols.length === 1 && /\s+-\s+/.test(cols[0])) {
          cols = cols[0].split(/\s+-\s+/).map(cleanText).filter(Boolean);
        }
      } else if (rawLine.includes(';')) {
        cols = rawLine.split(';').map(cleanText).filter(Boolean);
        if (cols.length >= 2 && /^\d+\.?$/.test(cols[0])) cols = cols.slice(1);
      } else if (rawLine.includes('|')) {
        cols = rawLine.split('|').map(cleanText).filter(Boolean);
        if (cols.length >= 2 && /^\d+\.?$/.test(cols[0])) cols = cols.slice(1);
      } else if (/\s+-\s+/.test(line)) {
        cols = line.split(/\s+-\s+/).map(cleanText).filter(Boolean);
        if (cols.length >= 2 && /^\d+\.?$/.test(cols[0])) cols = cols.slice(1);
      } else {
        const cleanedNo = line.replace(/^\d+[\.\)\-]\s+/, '').trim();
        cols = cleanedNo ? [cleanedNo] : [];
      }

      if (!cols.length || isLikelyTeacherHeader(cols)) {
        if (cols.length) skipped++;
        continue;
      }

      let name = '';
      let branch = '';
      if (cols.length === 1) {
        name = cols[0];
      } else if (cols.length === 2) {
        name = cols[0];
        branch = cols[1];
      } else {
        // 3+ sütun: Ad | Soyad | Branş veya Ad Soyad | Branş | Diğer
        if (!cols[0].includes(' ') && !cols[1].includes(' ')) {
          name = `${cols[0]} ${cols[1]}`.trim();
          branch = cols[2] || '';
        } else {
          name = cols[0];
          branch = cols[1] || '';
        }
      }

      if (name && !/^\d+$/.test(name)) {
        teachers.push({ name, branch });
      } else {
        skipped++;
      }
    }

    return {
      teachers: deduplicateTeachers(teachers),
      rawCount: teachers.length,
      skipped
    };
  }

  function parseTeachersWorkbook(wb) {
    if (!wb || !Array.isArray(wb.SheetNames) || typeof XLSX === 'undefined') {
      return { teachers: [], skipped: 0 };
    }
    const collected = [];
    let skipped = 0;

    wb.SheetNames.forEach((sheetName) => {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) return;
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      if (!Array.isArray(rows) || !rows.length) return;

      let colFullName = -1;
      let colName = -1;
      let colSurname = -1;
      let colBranch = -1;
      let startRow = 0;

      // İlk 10 satırda başlık ara
      for (let i = 0; i < Math.min(rows.length, 10); i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;
        let foundHeader = false;
        row.forEach((cell, idx) => {
          const val = normalizeKey(cell);
          if (!val) return;
          if (/ad[ıi]?\s*soyad[ıi]?|öğretmen|ogretmen|gözetmen|gozetmen/.test(val)) {
            colFullName = idx;
            foundHeader = true;
          } else if (val === 'adı' || val === 'adi' || val === 'ad') {
            colName = idx;
            foundHeader = true;
          } else if (val === 'soyadı' || val === 'soyadi' || val === 'soyad') {
            colSurname = idx;
            foundHeader = true;
          } else if (/branş|brans|alan|ders/.test(val)) {
            colBranch = idx;
            foundHeader = true;
          }
        });
        if (foundHeader) {
          startRow = i + 1;
          break;
        }
      }

      for (let i = startRow; i < rows.length; i++) {
        const row = rows[i];
        if (!Array.isArray(row)) continue;
        const nonEmpty = row.map(cleanText).filter(Boolean);
        if (!nonEmpty.length) continue;

        let name = '';
        let branch = '';

        if (colFullName !== -1) {
          name = cleanText(row[colFullName]);
          if (colBranch !== -1) branch = cleanText(row[colBranch]);
        } else if (colName !== -1) {
          const n = cleanText(row[colName]);
          const s = colSurname !== -1 ? cleanText(row[colSurname]) : '';
          name = `${n} ${s}`.trim();
          if (colBranch !== -1) branch = cleanText(row[colBranch]);
        } else {
          // Başlık yok: ilk metinsel sütunları kullan
          let cols = [...nonEmpty];
          if (cols.length >= 2 && /^\d+\.?$/.test(cols[0])) cols = cols.slice(1);
          if (!cols.length || isLikelyTeacherHeader(cols)) {
            skipped++;
            continue;
          }
          name = cols[0];
          branch = cols[1] || '';
        }

        if (name && !/^\d+$/.test(name) && !isLikelyTeacherHeader([name])) {
          collected.push({ name, branch });
        } else {
          skipped++;
        }
      }
    });

    return {
      teachers: deduplicateTeachers(collected),
      skipped
    };
  }

  // --- DERS İŞLEMLERİ ---
  function isCourseAllowedForClass(course, clsName, gradeKey) {
    if (!course) return false;
    const grades = Array.isArray(course.grades) ? course.grades.map(String).filter(Boolean) : [];
    const classes = Array.isArray(course.classes) ? course.classes.filter(Boolean) : [];
    if (grades.length === 0 && classes.length === 0) return true;

    const gKey = gradeKey !== undefined && gradeKey !== null ? String(gradeKey) : extractGradeKey(clsName);
    const clsNorm = normalizeKey(clsName);
    const inGrades = grades.length > 0 && grades.includes(gKey);
    const inClasses = classes.length > 0 && classes.some((c) => normalizeKey(c) === clsNorm);

    if (grades.length > 0 && classes.length > 0) return inGrades || inClasses;
    if (grades.length > 0) return inGrades;
    return inClasses;
  }

  function getCoursesForClass(clsName, coursesList) {
    const list = Array.isArray(coursesList) ? coursesList : load().courses;
    const gKey = extractGradeKey(clsName);
    return list.filter((c) => isCourseAllowedForClass(c, clsName, gKey));
  }

  function getCoursesForGrade(gradeKey, coursesList) {
    const list = Array.isArray(coursesList) ? coursesList : load().courses;
    const gStr = String(gradeKey);
    return list.filter((c) => {
      const grades = Array.isArray(c.grades) ? c.grades.map(String).filter(Boolean) : [];
      const classes = Array.isArray(c.classes) ? c.classes.filter(Boolean) : [];
      if (grades.length === 0 && classes.length === 0) return true;
      if (grades.includes(gStr)) return true;
      if (classes.some((cls) => extractGradeKey(cls) === gStr)) return true;
      return false;
    });
  }

  function addCourses(rawList, options) {
    const mergeExisting = Boolean(options && options.mergeExisting);
    const pool = load();
    const map = new Map(pool.courses.map((c) => [normalizeKey(c.name), c]));
    let added = 0;
    let updated = 0;

    (Array.isArray(rawList) ? rawList : []).forEach((item) => {
      const norm = normalizeCourse(item);
      if (!norm) return;
      const key = normalizeKey(norm.name);
      if (map.has(key)) {
        if (mergeExisting) {
          const prev = map.get(key);
          const prevAll = prev.grades.length === 0 && prev.classes.length === 0;
          const nextAll = norm.grades.length === 0 && norm.classes.length === 0;
          if (!prevAll && !nextAll) {
            const nextGrades = sortGradeList([...prev.grades, ...norm.grades]);
            const nextClasses = sortClassList([...prev.classes, ...norm.classes]);
            if (
              JSON.stringify(nextGrades) !== JSON.stringify(prev.grades) ||
              JSON.stringify(nextClasses) !== JSON.stringify(prev.classes)
            ) {
              prev.grades = nextGrades;
              prev.classes = nextClasses;
              updated++;
            }
          }
        }
      } else {
        map.set(key, norm);
        added++;
      }
    });

    pool.courses = Array.from(map.values());
    const saved = save(pool);
    return { ok: true, added, updated, total: saved.courses.length };
  }

  function addCourse(rawCourse) {
    const norm = normalizeCourse(rawCourse);
    if (!norm) return { ok: false, error: 'Ders adı boş olamaz.' };
    const pool = load();
    const key = normalizeKey(norm.name);
    const existing = pool.courses.find((c) => normalizeKey(c.name) === key);
    if (existing) {
      return { ok: false, exists: true, error: `"${existing.name}" ders havuzunda zaten kayıtlı.` };
    }
    pool.courses.push(norm);
    save(pool);
    return { ok: true, course: norm };
  }

  function updateCourse(oldName, updatedData) {
    const norm = normalizeCourse(updatedData);
    if (!norm) return { ok: false, error: 'Ders adı boş olamaz.' };
    const pool = load();
    const oldKey = normalizeKey(oldName);
    const newKey = normalizeKey(norm.name);
    const idx = pool.courses.findIndex((c) => normalizeKey(c.name) === oldKey);
    if (idx === -1) return { ok: false, error: 'Ders bulunamadı.' };
    const conflict = pool.courses.findIndex((c, i) => i !== idx && normalizeKey(c.name) === newKey);
    if (conflict !== -1) return { ok: false, error: `"${norm.name}" adında başka bir ders zaten kayıtlı.` };
    pool.courses[idx] = norm;
    save(pool);
    return { ok: true, course: norm };
  }

  function deleteCourse(name) {
    const pool = load();
    const key = normalizeKey(name);
    const before = pool.courses.length;
    pool.courses = pool.courses.filter((c) => normalizeKey(c.name) !== key);
    if (pool.courses.length === before) return { ok: false };
    save(pool);
    return { ok: true };
  }

  function clearCourses() {
    const pool = load();
    pool.courses = [];
    save(pool);
    return { ok: true };
  }

  function pruneDeletedClasses(validClassNames) {
    if (!Array.isArray(validClassNames)) return false;
    const validSet = new Set(validClassNames.map(normalizeKey));
    const pool = load();
    let changed = false;
    pool.courses.forEach((c) => {
      if (Array.isArray(c.classes) && c.classes.length > 0) {
        const filtered = c.classes.filter((cls) => validSet.has(normalizeKey(cls)));
        if (filtered.length !== c.classes.length) {
          c.classes = filtered;
          changed = true;
        }
      }
    });
    if (changed) save(pool);
    return changed;
  }

  function parseCoursesText(rawText, defaultGrades) {
    const grades = sortGradeList(defaultGrades);
    const lines = String(rawText || '').split(/\r?\n/);
    const out = [];
    for (const rawLine of lines) {
      let line = cleanText(rawLine);
      if (!line) continue;
      line = line.replace(/^\d+[\.\)\-]\s+/, '').trim();
      if (!line) continue;
      if (/^(ders(\s+ad[ıi])?|dersler)$/i.test(line)) continue;
      out.push({ name: line, grades: [...grades], classes: [] });
    }
    return deduplicateCourses(out, false);
  }

  function getKnownClassesFromApp() {
    const set = new Map();
    const pushClass = (cls) => {
      const clean = cleanText(cls);
      if (!clean) return;
      const key = normalizeKey(clean);
      if (!set.has(key)) set.set(key, clean);
    };

    try {
      const rawK = localStorage.getItem('kelebekDB_v6_27');
      if (rawK) {
        const k = JSON.parse(rawK);
        if (Array.isArray(k.allStudents)) {
          k.allStudents.forEach((s) => s && s.fullClass && pushClass(s.fullClass));
        }
      }
    } catch (_) {}

    try {
      if (window.CebirciRoster && typeof window.CebirciRoster.getStats === 'function') {
        const rs = window.CebirciRoster.getStats();
        (rs.classNames || []).forEach(pushClass);
      } else {
        const rawR = localStorage.getItem('cebirci_shared_roster_v1');
        if (rawR) {
          const r = JSON.parse(rawR);
          Object.keys((r && r.classes) || {}).forEach(pushClass);
        }
      }
    } catch (_) {}

    return Array.from(set.values()).sort(naturalCompareTr);
  }

  function getKnownGradesFromApp() {
    const classes = getKnownClassesFromApp();
    const grades = new Set();
    classes.forEach((c) => {
      const g = extractGradeKey(c);
      if (g && g !== 'Diğer') grades.add(g);
    });
    if (grades.size === 0) {
      return ['5', '6', '7', '8', '9', '10', '11', '12'];
    }
    return sortGradeList(Array.from(grades));
  }

  function seedFromLegacyKelebek() {
    try {
      const existingRaw = localStorage.getItem(STORAGE_KEY);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw);
        if (
          existing &&
          ((Array.isArray(existing.teachers) && existing.teachers.length > 0) ||
            (Array.isArray(existing.courses) && existing.courses.length > 0))
        ) {
          return false;
        }
      }

      const kRaw = localStorage.getItem('kelebekDB_v6_27');
      if (!kRaw) return false;
      const k = JSON.parse(kRaw);
      if (!k || typeof k !== 'object') return false;

      const teachers = Array.isArray(k.teachers) ? k.teachers : [];
      let courses = Array.isArray(k.courseCatalog) ? k.courseCatalog : [];

      if (courses.length === 0 && Array.isArray(k.examSessions)) {
        const seen = new Set();
        k.examSessions.forEach((sess) => {
          if (sess && Array.isArray(sess.availableCourses)) {
            sess.availableCourses.forEach((c) => {
              const clean = cleanText(c);
              if (clean && normalizeKey(clean) !== 'ders adı' && !seen.has(normalizeKey(clean))) {
                seen.add(normalizeKey(clean));
                courses.push({ name: clean, grades: [], classes: [] });
              }
            });
          }
        });
      }

      if (teachers.length === 0 && courses.length === 0) return false;
      save({ teachers, courses });
      return true;
    } catch (_) {
      return false;
    }
  }

  window.CebirciSchoolPool = {
    STORAGE_KEY,
    MEB_PRESETS,
    cleanText,
    normalizeKey,
    extractGradeKey,
    sortGradeList,
    sortClassList,
    normalizeTeacher,
    normalizeCourse,
    load,
    save,
    getStats,
    addTeacher,
    addTeachers,
    updateTeacher,
    deleteTeacher,
    clearTeachers,
    parseTeachersText,
    parseTeachersWorkbook,
    isCourseAllowedForClass,
    getCoursesForClass,
    getCoursesForGrade,
    addCourse,
    addCourses,
    updateCourse,
    deleteCourse,
    clearCourses,
    pruneDeletedClasses,
    parseCoursesText,
    getKnownClassesFromApp,
    getKnownGradesFromApp,
    seedFromLegacyKelebek
  };
})();
