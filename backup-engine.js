(function () {
  const BACKUP_FORMAT = 'cebirci-kelebek-unified-backup';
  const LEGACY_BACKUP_FORMAT = 'cebirci-ogretmen-unified-backup';
  const ENCRYPTED_BACKUP_FORMAT = 'cebirci-kelebek-encrypted-backup';
  const LEGACY_ENCRYPTED_BACKUP_FORMAT = 'cebirci-ogretmen-encrypted-backup';
  const SCHEMA_VERSION = 1;
  const META_DB_NAME = 'CebirciOgretmenMetaDB';
  const META_STORE_NAME = 'unified_snapshots';
  const MAX_HISTORY_ITEMS = 15;
  const PBKDF2_ITERATIONS = 250000;
  const NOT_DB_NAME = 'CebirciNotDB';
  const LEGACY_NOT_DB_NAME = 'eOkul_V26_DB';

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToUint8Array(base64) {
    const binary = atob(base64 || '');
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function hasWebCrypto() {
    return typeof window !== 'undefined' && Boolean(window.crypto && window.crypto.subtle);
  }

  function isEncryptedBackup(json) {
    return Boolean(
      json &&
      typeof json === 'object' &&
      (json.format === ENCRYPTED_BACKUP_FORMAT || json.format === LEGACY_ENCRYPTED_BACKUP_FORMAT) &&
      typeof json.salt === 'string' &&
      typeof json.iv === 'string' &&
      typeof json.ciphertext === 'string'
    );
  }

  async function deriveAesKey(password, saltBytes, iterations, usages) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(String(password || '')),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: Number(iterations) || PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  async function encryptBackupPayload(snapshot, password) {
    if (!hasWebCrypto()) {
      throw new Error('Bu ortamda Web Crypto API (AES-256 şifreleme) desteklenmiyor.');
    }
    const pwd = String(password || '');
    if (pwd.length < 6) {
      throw new Error('Yedek parolası en az 6 karakter olmalıdır.');
    }
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    window.crypto.getRandomValues(salt);
    window.crypto.getRandomValues(iv);

    const key = await deriveAesKey(pwd, salt, PBKDF2_ITERATIONS, ['encrypt']);
    const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
    const encryptedBuf = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plaintext
    );

    return {
      format: ENCRYPTED_BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      appName: 'Cebirci Kelebek',
      appVersion: String(window.CEBIRCI_VERSION || '1.0.0'),
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      cipher: 'AES-256-GCM',
      createdAt: snapshot.createdAt || new Date().toISOString(),
      salt: arrayBufferToBase64(salt.buffer),
      iv: arrayBufferToBase64(iv.buffer),
      ciphertext: arrayBufferToBase64(encryptedBuf)
    };
  }

  async function decryptBackupPayload(envelope, password) {
    if (!hasWebCrypto()) {
      throw new Error('Bu ortamda Web Crypto API (AES-256 şifre çözme) desteklenmiyor.');
    }
    if (!isEncryptedBackup(envelope)) {
      throw new Error('Geçersiz şifreli yedek dosyası.');
    }
    const pwd = String(password || '');
    if (!pwd) {
      throw new Error('Lütfen yedek parolasını girin.');
    }
    const salt = base64ToUint8Array(envelope.salt);
    const iv = base64ToUint8Array(envelope.iv);
    const ciphertext = base64ToUint8Array(envelope.ciphertext);
    const iterations = Math.max(100000, Number(envelope.iterations) || PBKDF2_ITERATIONS);

    try {
      const key = await deriveAesKey(pwd, salt, iterations, ['decrypt']);
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );
      const text = new TextDecoder().decode(plainBuf);
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Çözülen yedek içeriği geçersiz.');
      }
      return parsed;
    } catch (_) {
      throw new Error('Parola hatalı veya şifreli yedek dosyası bozulmuş.');
    }
  }

  async function serializeValue(val) {
    if (val === null || val === undefined) return val;
    if (typeof val !== 'object') return val;

    if (typeof Blob !== 'undefined' && val instanceof Blob) {
      const buf = await val.arrayBuffer();
      return {
        __cebirciType: 'Blob',
        mime: val.type || 'application/octet-stream',
        base64: arrayBufferToBase64(buf)
      };
    }

    if (val instanceof ArrayBuffer) {
      return {
        __cebirciType: 'ArrayBuffer',
        base64: arrayBufferToBase64(val)
      };
    }

    if (ArrayBuffer.isView(val)) {
      const slice = val.buffer.slice(val.byteOffset, val.byteOffset + val.byteLength);
      return {
        __cebirciType: 'ArrayBuffer',
        base64: arrayBufferToBase64(slice)
      };
    }

    if (val instanceof Date) {
      return {
        __cebirciType: 'Date',
        iso: val.toISOString()
      };
    }

    if (Array.isArray(val)) {
      const arr = new Array(val.length);
      for (let i = 0; i < val.length; i++) {
        arr[i] = await serializeValue(val[i]);
      }
      return arr;
    }

    const out = {};
    for (const key of Object.keys(val)) {
      out[key] = await serializeValue(val[key]);
    }
    return out;
  }

  function deserializeValue(val) {
    if (val === null || val === undefined) return val;
    if (typeof val !== 'object') return val;

    if (val.__cebirciType === 'Blob') {
      const bytes = base64ToUint8Array(val.base64);
      return new Blob([bytes], { type: val.mime || 'application/octet-stream' });
    }
    if (val.__cebirciType === 'ArrayBuffer') {
      return base64ToUint8Array(val.base64).buffer;
    }
    if (val.__cebirciType === 'Date') {
      return new Date(val.iso);
    }

    if (Array.isArray(val)) {
      return val.map(deserializeValue);
    }

    const out = {};
    for (const key of Object.keys(val)) {
      out[key] = deserializeValue(val[key]);
    }
    return out;
  }

  function openExistingDb(dbName) {
    return new Promise((resolve, reject) => {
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
        reject(req.error);
      };
    });
  }

  function deleteDb(dbName) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(dbName);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  function readAllFromStore(db, storeName) {
    return new Promise((resolve, reject) => {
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
          resolve({
            keyPath: store.keyPath,
            autoIncrement: store.autoIncrement,
            records
          });
        }
      };
      req.onerror = function () {
        reject(req.error);
      };
    });
  }

  async function discoverDatabaseNames() {
    const names = new Set();
    if (Array.isArray(window.CEBIRCI_APPS)) {
      window.CEBIRCI_APPS.forEach((app) => {
        if (Array.isArray(app.dbNames)) {
          app.dbNames.forEach((n) => n && names.add(n));
        }
      });
    }
    if (typeof indexedDB.databases === 'function') {
      try {
        const list = await indexedDB.databases();
        list.forEach((item) => {
          if (item && item.name) names.add(item.name);
        });
      } catch (_) {}
    }
    names.delete(META_DB_NAME);
    return Array.from(names);
  }

  async function exportIndexedDb(dbName) {
    const db = await openExistingDb(dbName);
    if (!db) return null;
    try {
      const stores = {};
      const storeNames = Array.from(db.objectStoreNames);
      for (const sName of storeNames) {
        const raw = await readAllFromStore(db, sName);
        const serializedRecords = [];
        for (const rec of raw.records) {
          serializedRecords.push({
            key: rec.key,
            value: await serializeValue(rec.value)
          });
        }
        stores[sName] = {
          keyPath: raw.keyPath,
          autoIncrement: raw.autoIncrement,
          records: serializedRecords
        };
      }
      return {
        version: db.version,
        stores
      };
    } finally {
      db.close();
    }
  }

  async function restoreIndexedDb(dbName, dbDump) {
    if (!dbDump || !dbDump.stores) return;
    await deleteDb(dbName);
    const version = Math.max(1, Number(dbDump.version) || 1);
    const storeNames = Object.keys(dbDump.stores);

    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, version);
      req.onupgradeneeded = function (e) {
        const database = e.target.result;
        for (const sName of storeNames) {
          if (!database.objectStoreNames.contains(sName)) {
            const meta = dbDump.stores[sName];
            const opts = {};
            if (meta.keyPath !== null && meta.keyPath !== undefined) {
              opts.keyPath = meta.keyPath;
            }
            if (meta.autoIncrement) {
              opts.autoIncrement = true;
            }
            database.createObjectStore(sName, opts);
          }
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error);
      };
    });

    try {
      if (storeNames.length === 0) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeNames, 'readwrite');
        for (const sName of storeNames) {
          const store = tx.objectStore(sName);
          const meta = dbDump.stores[sName];
          store.clear();
          for (const rec of meta.records || []) {
            const val = deserializeValue(rec.value);
            if (meta.keyPath !== null && meta.keyPath !== undefined) {
              store.put(val);
            } else {
              store.put(val, rec.key);
            }
          }
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function getLiveStats() {
    const stats = {
      analiz: { classes: 0, students: 0 },
      not: { classes: 0, students: 0 },
      kelebek: { students: 0, rooms: 0, sessions: 0 },
      roster: { classes: 0, students: 0 },
      schoolPool: { courses: 0, teachers: 0 },
      extraKeys: 0
    };

    try {
      if (window.CebirciSchoolPool && typeof window.CebirciSchoolPool.getStats === 'function') {
        const ps = window.CebirciSchoolPool.getStats();
        stats.schoolPool.courses = ps.courseCount || 0;
        stats.schoolPool.teachers = ps.teacherCount || 0;
      } else {
        const pRaw = localStorage.getItem('cebirci_school_pool_v1');
        if (pRaw) {
          const pObj = JSON.parse(pRaw);
          stats.schoolPool.courses = Array.isArray(pObj && pObj.courses) ? pObj.courses.length : 0;
          stats.schoolPool.teachers = Array.isArray(pObj && pObj.teachers) ? pObj.teachers.length : 0;
        }
      }
    } catch (_) {}

    try {
      if (window.CebirciRoster && typeof window.CebirciRoster.getStats === 'function') {
        const rs = window.CebirciRoster.getStats();
        stats.roster.classes = rs.classCount || 0;
        stats.roster.students = rs.studentCount || 0;
      } else {
        const rRaw = localStorage.getItem('cebirci_shared_roster_v1');
        if (rRaw) {
          const rObj = JSON.parse(rRaw);
          const classes = (rObj && rObj.classes) || {};
          const keys = Object.keys(classes);
          stats.roster.classes = keys.length;
          stats.roster.students = keys.reduce((sum, k) => sum + ((classes[k].students || []).length), 0);
        }
      }
    } catch (_) {}

    try {
      const kRaw = localStorage.getItem('kelebekDB_v6_27');
      if (kRaw) {
        const k = JSON.parse(kRaw);
        stats.kelebek.students = Array.isArray(k.allStudents) ? k.allStudents.length : 0;
        stats.kelebek.rooms = Array.isArray(k.examRooms) ? k.examRooms.length : 0;
        stats.kelebek.sessions = Array.isArray(k.examSessions) ? k.examSessions.length : 0;
      }
    } catch (_) {}

    try {
      const aDb = await openExistingDb('CebirciAnalizDB');
      if (aDb) {
        try {
          if (aDb.objectStoreNames.contains('active_data')) {
            const raw = await readAllFromStore(aDb, 'active_data');
            const current = raw.records.find((r) => r.key === 'current');
            const classes = current && current.value && current.value.data && current.value.data.classes;
            if (classes && typeof classes === 'object') {
              const keys = Object.keys(classes);
              stats.analiz.classes = keys.length;
              stats.analiz.students = keys.reduce((sum, k) => sum + ((classes[k].students || []).length), 0);
            }
          }
        } finally {
          aDb.close();
        }
      }
    } catch (_) {}

    try {
      let nDb = await openExistingDb(NOT_DB_NAME);
      if (!nDb) {
        nDb = await openExistingDb(LEGACY_NOT_DB_NAME);
      }
      if (nDb) {
        try {
          if (nDb.objectStoreNames.contains('classes')) {
            const raw = await readAllFromStore(nDb, 'classes');
            stats.not.classes = raw.records.length;
            stats.not.students = raw.records.reduce(
              (sum, r) => sum + (r.value && Array.isArray(r.value.students) ? r.value.students.length : 0),
              0
            );
          }
        } finally {
          nDb.close();
        }
      }
    } catch (_) {}

    return stats;
  }

  async function createUnifiedSnapshot() {
    const lsDump = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        lsDump[key] = localStorage.getItem(key);
      }
    }

    const dbNames = await discoverDatabaseNames();
    const idbDump = {};
    for (const dbName of dbNames) {
      const dump = await exportIndexedDb(dbName);
      if (dump && Object.keys(dump.stores).length > 0) {
        idbDump[dbName] = dump;
      }
    }

    const stats = await getLiveStats();
    const appVersion = String(window.CEBIRCI_VERSION || '1.0.0');

    return {
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      appName: 'Cebirci Kelebek',
      appVersion,
      createdAt: new Date().toISOString(),
      summary: stats,
      localStorage: lsDump,
      indexedDB: idbDump
    };
  }

  async function restoreUnifiedPayload(payload, options) {
    if (!payload || (payload.format !== BACKUP_FORMAT && payload.format !== LEGACY_BACKUP_FORMAT)) {
      throw new Error('Geçersiz birleşik yedek dosyası.');
    }

    if (options && typeof options.onBeforeRestore === 'function') {
      await options.onBeforeRestore();
      await new Promise((r) => setTimeout(r, 150));
    }

    localStorage.clear();
    if (payload.localStorage && typeof payload.localStorage === 'object') {
      for (const key of Object.keys(payload.localStorage)) {
        localStorage.setItem(key, String(payload.localStorage[key]));
      }
    }

    const existingNames = await discoverDatabaseNames();
    for (const dbName of existingNames) {
      await deleteDb(dbName);
    }

    if (payload.indexedDB && typeof payload.indexedDB === 'object') {
      for (const dbName of Object.keys(payload.indexedDB)) {
        if (dbName === META_DB_NAME) continue;
        // Eski yedeklerdeki eOkul_V26_DB verisini otomatik olarak CebirciNotDB'ye taşı
        const targetDbName = dbName === LEGACY_NOT_DB_NAME ? NOT_DB_NAME : dbName;
        if (dbName === LEGACY_NOT_DB_NAME && payload.indexedDB[NOT_DB_NAME]) {
          continue;
        }
        await restoreIndexedDb(targetDbName, payload.indexedDB[dbName]);
      }
    }

    try {
      if (!localStorage.getItem('cebirci_shared_roster_v1') &&
          window.CebirciRoster &&
          typeof window.CebirciRoster.seedFromExistingApps === 'function') {
        await window.CebirciRoster.seedFromExistingApps();
      }
    } catch (_) {}

    try {
      if (!localStorage.getItem('cebirci_school_pool_v1') &&
          window.CebirciSchoolPool &&
          typeof window.CebirciSchoolPool.seedFromLegacyKelebek === 'function') {
        window.CebirciSchoolPool.seedFromLegacyKelebek();
      }
    } catch (_) {}
  }

  async function detectAndImportLegacyBackup(json, options) {
    if (!json || typeof json !== 'object') {
      throw new Error('Dosya geçerli bir JSON verisi içermiyor.');
    }

    if (json.format === BACKUP_FORMAT || json.format === LEGACY_BACKUP_FORMAT) {
      await restoreUnifiedPayload(json, options);
      return { kind: 'unified', label: 'Tam Birleşik Yedek' };
    }

    const isLegacyAnaliz = Boolean(json.data && json.data.classes && typeof json.data.classes === 'object');
    const isLegacyKelebek = Array.isArray(json.allStudents);
    const isLegacyNot = Boolean(json.meta && Array.isArray(json.classList));
    const isLegacyProje = Boolean(Array.isArray(json.criteria) && Array.isArray(json.students));

    if (!isLegacyAnaliz && !isLegacyKelebek && !isLegacyNot && !isLegacyProje) {
      throw new Error('Bu JSON dosyası tanınan bir Cebirci yedeği formatında değil.');
    }

    if (options && typeof options.onBeforeRestore === 'function') {
      await options.onBeforeRestore();
      await new Promise((r) => setTimeout(r, 150));
    }

    // 1. Analiz eski tekil yedeği
    if (isLegacyAnaliz) {
      const existing = (await exportIndexedDb('CebirciAnalizDB')) || {
        version: 1,
        stores: {
          active_data: { keyPath: 'id', autoIncrement: false, records: [] },
          backups: { keyPath: 'id', autoIncrement: true, records: [] }
        }
      };
      if (!existing.stores.active_data) {
        existing.stores.active_data = { keyPath: 'id', autoIncrement: false, records: [] };
      }
      existing.stores.active_data.records = [
        {
          key: 'current',
          value: { id: 'current', mode: json.mode || 'GENEL', data: json.data }
        }
      ];
      await restoreIndexedDb('CebirciAnalizDB', existing);
      try {
        if (window.CebirciRoster && typeof window.CebirciRoster.mergeParsedClasses === 'function') {
          const toMerge = {};
          for (const clsName of Object.keys(json.data.classes)) {
            if (/\(Örnek\)/i.test(clsName)) continue;
            const list = json.data.classes[clsName]?.students;
            if (Array.isArray(list) && list.length > 0) {
              toMerge[clsName] = list.map((s) => ({ no: s.no, fullName: s.name }));
            }
          }
          if (Object.keys(toMerge).length > 0) {
            window.CebirciRoster.mergeParsedClasses(toMerge, 'backup-seed');
          }
        }
      } catch (_) {}
      return { kind: 'legacy-analiz', label: 'Sınav Analiz (Tekil Yedek)' };
    }

    // 2. Kelebek eski tekil yedeği
    if (Array.isArray(json.allStudents)) {
      const dataToStore = {
        schoolName: json.schoolName || '',
        examPeriod: json.examPeriod || '',
        allStudents: json.allStudents || [],
        examRooms: json.examRooms || [],
        examSessions: json.examSessions || [],
        activeSessionId: json.activeSessionId || null,
        currentDistribution: json.currentDistribution || json.distribution || [],
        teachers: Array.isArray(json.teachers) ? json.teachers : [],
        courseCatalog: Array.isArray(json.courseCatalog) ? json.courseCatalog : []
      };
      localStorage.setItem('kelebekDB_v6_27', JSON.stringify(dataToStore));
      try {
        if (window.CebirciSchoolPool) {
          if (dataToStore.teachers.length > 0) {
            window.CebirciSchoolPool.addTeachers(dataToStore.teachers);
          }
          if (dataToStore.courseCatalog.length > 0) {
            window.CebirciSchoolPool.addCourses(dataToStore.courseCatalog, { mergeExisting: true });
          } else {
            window.CebirciSchoolPool.seedFromLegacyKelebek();
          }
        }
      } catch (_) {}
      try {
        if (window.CebirciRoster && typeof window.CebirciRoster.mergeParsedClasses === 'function') {
          const toMerge = {};
          for (const s of dataToStore.allStudents) {
            const cls = s.fullClass;
            if (!cls) continue;
            if (!toMerge[cls]) toMerge[cls] = [];
            toMerge[cls].push({
              no: s.id,
              name: s.name,
              surname: s.surname,
              fullName: `${s.name || ''} ${s.surname || ''}`.trim(),
              gender: s.gender
            });
          }
          if (Object.keys(toMerge).length > 0) {
            window.CebirciRoster.mergeParsedClasses(toMerge, 'backup-seed');
          }
        }
      } catch (_) {}
      return { kind: 'legacy-kelebek', label: 'Kelebek Sistemi (Tekil Yedek)' };
    }

    // 3. Not eski tekil yedeği
    if (json.meta && Array.isArray(json.classList)) {
      const existing = (await exportIndexedDb(NOT_DB_NAME)) || (await exportIndexedDb(LEGACY_NOT_DB_NAME)) || {
        version: 2,
        stores: {
          meta: { keyPath: null, autoIncrement: false, records: [] },
          classes: { keyPath: null, autoIncrement: false, records: [] },
          criteria: { keyPath: null, autoIncrement: false, records: [] },
          layout: { keyPath: null, autoIncrement: false, records: [] },
          backups: { keyPath: 'id', autoIncrement: true, records: [] }
        }
      };
      const prevProje = (existing.stores.meta && Array.isArray(existing.stores.meta.records))
        ? existing.stores.meta.records.find((r) => r.key === 'proje_data')
        : null;
      const metaRecords = [{ key: 'info', value: json.meta }];
      if (prevProje) metaRecords.push(prevProje);
      existing.stores.meta = {
        keyPath: null,
        autoIncrement: false,
        records: metaRecords
      };
      existing.stores.classes = {
        keyPath: null,
        autoIncrement: false,
        records: json.classList.map((item) => ({ key: item.name, value: item.data }))
      };
      await restoreIndexedDb(NOT_DB_NAME, existing);
      await deleteDb(LEGACY_NOT_DB_NAME);
      try {
        if (window.CebirciRoster && typeof window.CebirciRoster.mergeParsedClasses === 'function') {
          const toMerge = {};
          for (const item of json.classList) {
            const baseName = String(item.name || '').replace(/_s?\d+$/, '').trim();
            const list = item.data && item.data.students;
            if (baseName && Array.isArray(list) && list.length > 0) {
              toMerge[baseName] = list.map((s) => ({ no: s.no, fullName: s.ad }));
            }
          }
          if (Object.keys(toMerge).length > 0) {
            window.CebirciRoster.mergeParsedClasses(toMerge, 'backup-seed');
          }
        }
      } catch (_) {}
      return { kind: 'legacy-not', label: 'Cebirci Not (Tekil Yedek)' };
    }

    // 4. Proje Ödevi eski tekil yedeği
    if (Array.isArray(json.criteria) && Array.isArray(json.students)) {
      const existing = (await exportIndexedDb(NOT_DB_NAME)) || (await exportIndexedDb(LEGACY_NOT_DB_NAME)) || {
        version: 2,
        stores: {
          meta: { keyPath: null, autoIncrement: false, records: [] },
          classes: { keyPath: null, autoIncrement: false, records: [] },
          criteria: { keyPath: null, autoIncrement: false, records: [] },
          layout: { keyPath: null, autoIncrement: false, records: [] },
          backups: { keyPath: 'id', autoIncrement: true, records: [] }
        }
      };
      if (!existing.stores.meta) {
        existing.stores.meta = { keyPath: null, autoIncrement: false, records: [] };
      }
      const filteredMeta = (existing.stores.meta.records || []).filter((r) => r.key !== 'proje_data');
      filteredMeta.push({ key: 'proje_data', value: json });
      existing.stores.meta.records = filteredMeta;
      await restoreIndexedDb(NOT_DB_NAME, existing);
      await deleteDb(LEGACY_NOT_DB_NAME);
      return { kind: 'legacy-proje', label: 'Proje Ödevi (Tekil Yedek)' };
    }

    throw new Error('Bu JSON dosyası tanınan bir Cebirci yedeği formatında değil.');
  }

  function openMetaDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(META_DB_NAME, 1);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(META_STORE_NAME)) {
          db.createObjectStore(META_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveHistorySnapshot(snapshot) {
    const db = await openMetaDb();
    try {
      const jsonText = JSON.stringify(snapshot);
      const item = {
        id: Date.now(),
        createdAt: snapshot.createdAt,
        sizeBytes: jsonText.length,
        summary: snapshot.summary,
        payload: snapshot
      };
      await new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE_NAME, 'readwrite');
        const store = tx.objectStore(META_STORE_NAME);
        store.put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      const all = await listHistorySnapshots();
      if (all.length > MAX_HISTORY_ITEMS) {
        const toDelete = all.slice(MAX_HISTORY_ITEMS);
        for (const old of toDelete) {
          await deleteHistorySnapshot(old.id);
        }
      }
    } finally {
      db.close();
    }
  }

  async function listHistorySnapshots() {
    const db = await openMetaDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE_NAME, 'readonly');
        const store = tx.objectStore(META_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.id - a.id));
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  async function getHistorySnapshot(id) {
    const db = await openMetaDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE_NAME, 'readonly');
        const store = tx.objectStore(META_STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  }

  async function deleteHistorySnapshot(id) {
    const db = await openMetaDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE_NAME, 'readwrite');
        const store = tx.objectStore(META_STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async function wipeAllLocalData(options) {
    if (options && typeof options.onBeforeWipe === 'function') {
      await options.onBeforeWipe();
      await new Promise((r) => setTimeout(r, 150));
    }

    const dbNames = new Set(await discoverDatabaseNames());
    dbNames.add(META_DB_NAME);
    dbNames.add('CebirciKelebekDB');
    dbNames.add('CebirciAnalizDB');
    dbNames.add(NOT_DB_NAME);
    dbNames.add(LEGACY_NOT_DB_NAME);

    try {
      localStorage.clear();
    } catch (_) {}
    try {
      sessionStorage.clear();
    } catch (_) {}

    for (const dbName of dbNames) {
      await deleteDb(dbName);
    }
  }

  window.CebirciBackupEngine = {
    BACKUP_FORMAT,
    ENCRYPTED_BACKUP_FORMAT,
    hasWebCrypto,
    isEncryptedBackup,
    encryptBackupPayload,
    decryptBackupPayload,
    getLiveStats,
    createUnifiedSnapshot,
    restoreUnifiedPayload,
    detectAndImportLegacyBackup,
    wipeAllLocalData,
    saveHistorySnapshot,
    listHistorySnapshots,
    getHistorySnapshot,
    deleteHistorySnapshot
  };
})();
