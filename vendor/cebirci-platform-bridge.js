(function () {
  if (window.__cebirciBridgeInstalled) return;
  window.__cebirciBridgeInstalled = true;

  function getElectronHost() {
    try {
      if (window.cebirciHost) return window.cebirciHost;
      if (window.parent && window.parent !== window && window.parent.cebirciHost) {
        return window.parent.cebirciHost;
      }
    } catch (_) {}
    return null;
  }

  function getAndroidBridge() {
    try {
      if (window.CebirciAndroid) return window.CebirciAndroid;
      if (window.parent && window.parent !== window && window.parent.CebirciAndroid) {
        return window.parent.CebirciAndroid;
      }
    } catch (_) {}
    return null;
  }

  function openExternalUrl(url) {
    if (!url || !/^https?:\/\//i.test(url)) return false;
    const host = getElectronHost();
    if (host && typeof host.openExternal === 'function') {
      host.openExternal(url);
      return true;
    }
    const android = getAndroidBridge();
    if (android && typeof android.openExternal === 'function') {
      android.openExternal(url);
      return true;
    }
    return false;
  }

  // 1. Harici HTTPS/HTTP bağlantıları sistem tarayıcısında aç
  document.addEventListener(
    'click',
    function (e) {
      const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!anchor || anchor.hasAttribute('data-cebirci-external-confirm')) return;
      const href = anchor.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href) && (anchor.target === '_blank' || window !== window.top)) {
        if (openExternalUrl(href)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    },
    true
  );

  // 2. Iframe içinden kabuk klavye kısayollarını (Ctrl+1..9) ilet
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && /^[1-9]$/.test(e.key)) {
      if (window.parent && window.parent !== window) {
        e.preventDefault();
        window.parent.postMessage({ type: 'cebirci-shortcut', key: e.key }, '*');
      }
    }
  });

  // 3. Android WebView dosya indirme ve yazdırma köprüsü
  const androidBridge = getAndroidBridge();
  if (androidBridge) {
    function arrayBufferToBase64(buffer) {
      const bytes = new Uint8Array(buffer);
      const chunkSize = 0x8000;
      let binary = '';
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
      }
      return btoa(binary);
    }

    async function handleAndroidDownload(anchor) {
      const href = anchor.getAttribute('href') || anchor.href || '';
      const fileName = anchor.getAttribute('download') || 'cebirci-dosya';
      if (!href || (!href.startsWith('blob:') && !href.startsWith('data:'))) return false;
      try {
        const res = await fetch(href);
        const blob = await res.blob();
        const buf = await blob.arrayBuffer();
        const b64 = arrayBufferToBase64(buf);
        const mime = blob.type || 'application/octet-stream';
        androidBridge.saveFile(fileName, mime, b64);
        return true;
      } catch (err) {
        console.error('Android dosya kaydetme hatası:', err);
        return false;
      }
    }

    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      const dl = this.getAttribute('download');
      const href = this.getAttribute('href') || '';
      if (dl !== null && (href.startsWith('blob:') || href.startsWith('data:'))) {
        handleAndroidDownload(this);
        return;
      }
      return nativeClick.apply(this, arguments);
    };

    document.addEventListener(
      'click',
      function (e) {
        const a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
        if (!a) return;
        const href = a.getAttribute('href') || '';
        if (href.startsWith('blob:') || href.startsWith('data:')) {
          e.preventDefault();
          e.stopPropagation();
          handleAndroidDownload(a);
        }
      },
      true
    );

    function extractTitle(html) {
      const m = String(html || '').match(/<title[^>]*>([^<]+)<\/title>/i);
      return m && m[1] ? m[1].trim() : 'Cebirci Kelebek Raporu';
    }

    function openAndroidPreviewOverlay(html) {
      const old = document.getElementById('cebirci-android-print-overlay');
      if (old) old.remove();

      const overlay = document.createElement('div');
      overlay.id = 'cebirci-android-print-overlay';
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;background:#0f172a;display:flex;flex-direction:column;';

      const bar = document.createElement('div');
      bar.style.cssText =
        'height:48px;background:#1e293b;color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 12px;border-bottom:1px solid rgba(255,255,255,0.12);font-family:sans-serif;flex-shrink:0;';

      const titleEl = document.createElement('span');
      titleEl.textContent = extractTitle(html);
      titleEl.style.cssText = 'font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:8px;align-items:center;';

      const printBtn = document.createElement('button');
      printBtn.textContent = 'Yazdır / PDF';
      printBtn.style.cssText =
        'background:#0f766e;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:600;cursor:pointer;';

      const closeBtn = document.createElement('button');
      closeBtn.textContent = 'Kapat';
      closeBtn.style.cssText =
        'background:#334155;color:#fff;border:none;border-radius:8px;padding:7px 12px;font-size:13px;font-weight:600;cursor:pointer;';

      actions.appendChild(printBtn);
      actions.appendChild(closeBtn);
      bar.appendChild(titleEl);
      bar.appendChild(actions);

      const frame = document.createElement('iframe');
      frame.style.cssText = 'flex:1;width:100%;border:0;background:#fff;';
      overlay.appendChild(bar);
      overlay.appendChild(frame);
      document.body.appendChild(overlay);

      const doc = frame.contentDocument || frame.contentWindow.document;
      doc.open();
      doc.write(html);
      doc.close();

      function triggerNativePrint() {
        try {
          const innerDoc = frame.contentDocument;
          // Canvas grafikleri varsa PNG'ye çevir ki Android PrintManager'da net çıksın
          innerDoc.querySelectorAll('canvas').forEach(function (canvas) {
            try {
              const img = innerDoc.createElement('img');
              img.src = canvas.toDataURL('image/png');
              img.style.cssText = 'width:100%;height:100%;object-fit:contain;';
              canvas.parentNode.replaceChild(img, canvas);
            } catch (_) {}
          });
          const serialized = '<!DOCTYPE html>\n' + innerDoc.documentElement.outerHTML;
          androidBridge.printHtml(extractTitle(html), serialized);
        } catch (err) {
          androidBridge.printHtml(extractTitle(html), html);
        }
      }

      frame.addEventListener('load', function () {
        try {
          const innerBtn = frame.contentDocument.querySelector('.btn-print');
          if (innerBtn) {
            innerBtn.onclick = function (ev) {
              ev.preventDefault();
              triggerNativePrint();
            };
          }
        } catch (_) {}
      });

      printBtn.onclick = triggerNativePrint;
      closeBtn.onclick = function () {
        overlay.remove();
      };
    }

    const originalOpen = window.open;
    window.open = function (url) {
      if (!url || url === 'about:blank') {
        let buffer = '';
        let printed = false;
        let closed = false;
        const listeners = {};

        const docProxy = {
          open: function () {
            buffer = '';
          },
          write: function (chunk) {
            buffer += String(chunk || '');
          },
          writeln: function (chunk) {
            buffer += String(chunk || '') + '\n';
          },
          close: function () {
            if (/class=["'][^"']*btn-print/i.test(buffer)) {
              openAndroidPreviewOverlay(buffer);
            }
          },
          fonts: { ready: Promise.resolve() },
          getElementById: function () {
            return null;
          }
        };

        const winProxy = {
          document: docProxy,
          get closed() {
            return closed;
          },
          focus: function () {},
          addEventListener: function (ev, fn) {
            listeners[ev] = listeners[ev] || [];
            listeners[ev].push(fn);
          },
          print: function () {
            if (printed) return;
            printed = true;
            if (listeners.beforeprint) {
              listeners.beforeprint.forEach(function (fn) {
                try { fn(); } catch (_) {}
              });
            }
            androidBridge.printHtml(extractTitle(buffer), buffer);
          },
          close: function () {
            closed = true;
          }
        };
        return winProxy;
      }
      if (/^https?:\/\//i.test(url)) {
        openExternalUrl(url);
        return null;
      }
      return originalOpen ? originalOpen.apply(window, arguments) : null;
    };
  } else {
    // 4. Electron masaüstü yazdırma / PDF kaydet köprüsü (İndirilenler + hazır dosya adı)
    const electronHost = getElectronHost();
    if (electronHost && typeof electronHost.printCurrentWindow === 'function') {
      const nativeOpen = window.open;
      window.open = function (url) {
        if (!url || url === 'about:blank') {
          const popup = nativeOpen.apply(window, arguments);
          if (!popup) return popup;

          const nativeClose = popup.close.bind(popup);
          popup.close = function () {
            if (popup.__cebirciPrintPending) {
              popup.__cebirciCloseAfterPrint = true;
              return;
            }
            return nativeClose();
          };

          function attachElectronPrintHook() {
            try {
              popup.print = function () {
                if (popup.__cebirciPrintPending) return;
                popup.__cebirciPrintPending = true;
                try {
                  popup.dispatchEvent(new Event('beforeprint'));
                } catch (_) {}
                setTimeout(async function () {
                  try {
                    const host = popup.cebirciHost || electronHost;
                    const title = (popup.document && popup.document.title) || document.title || 'Cebirci_Kelebek_Rapor';
                    await host.printCurrentWindow({ title });
                  } catch (err) {
                    console.error('Electron yazdırma hatası:', err);
                  } finally {
                    popup.__cebirciPrintPending = false;
                    if (popup.__cebirciCloseAfterPrint) {
                      popup.__cebirciCloseAfterPrint = false;
                      try { nativeClose(); } catch (_) {}
                    }
                  }
                }, 60);
              };
            } catch (_) {}
          }

          attachElectronPrintHook();

          try {
            const doc = popup.document;
            if (doc && typeof doc.close === 'function' && !doc.__cebirciWrapped) {
              doc.__cebirciWrapped = true;
              const nativeDocClose = doc.close.bind(doc);
              doc.close = function () {
                const res = nativeDocClose();
                attachElectronPrintHook();
                return res;
              };
            }
          } catch (_) {}

          return popup;
        }
        return nativeOpen.apply(window, arguments);
      };
    }
  }
})();
