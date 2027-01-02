#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../env.sh"
cd "$SCRIPT_DIR"

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
    . "$NVM_DIR/nvm.sh"
    if nvm ls 24 2>/dev/null | grep -q 'v24\.'; then
        nvm use 24
    fi
fi

SDK_COMPAT_LINK=""
WINDOWS_STAGING_DIR=""

cleanup_all() {
    if [ -n "$WINDOWS_STAGING_DIR" ] && [ -d "$WINDOWS_STAGING_DIR" ]; then
        rm -rf -- "$WINDOWS_STAGING_DIR" || true
    fi
    if [ -n "$SDK_COMPAT_LINK" ] && [ -L "$SDK_COMPAT_LINK" ] \
        && [ "$(readlink -f -- "$SDK_COMPAT_LINK")" = "${ANDROID_HOME:-}" ]; then
        rm -- "$SDK_COMPAT_LINK" || true
    fi
}

kapanis_bekle() {
    cleanup_all
    echo ""
    echo "----------------------------------------------------"
    echo "İşlem bitti. Pencereyi kapatmak için ENTER'a basın."
    echo "----------------------------------------------------"
    if [ -t 0 ]; then
        read -r || true
    else
        echo "Etkileşimli terminal bulunamadığından bekleme atlandı."
    fi
}
trap kapanis_bekle EXIT

# --- AYARLAR ---
APP_NAME="Cebirci Kelebek"
APP_SLUG="cebirci-kelebek"
APP_ID="com.cebirci.ogretmen"
MAIN_HTML="index.html"
ICON_FILE="cebirci-kelebek.png"
ELECTRON_VERSION="${ELECTRON_VERSION:-44.9.3}"
ELECTRON_BUILDER_VERSION="24.13.3"
BUILD_DIR="Cebirci_Derleme_Ofisi"
APK_DIR="Cebirci_Mobil_Fabrikasi"
FINAL_DIR="$OUT_KELEBEK_DIR"

GREEN='\033[0;32m'
RED='\033[0;31m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

# 0. ÖN KONTROLLER
for req in "$MAIN_HTML" "$ICON_FILE" "telegram.png" "main.js" "preload.js" "shell.css" "shell.js" "backup-engine.js" \
    "apps/registry.js" "apps/kelebek.html" \
    "vendor/xlsx.full.min.js" \
    "vendor/cebirci-platform-bridge.js" "vendor/cebirci-roster.js" "vendor/cebirci-school-pool.js" "vendor/solver/highs-loader.js" "vendor/solver/type-solver.js" "vendor/solver/highs.wasm"; do
    if [ ! -f "$req" ]; then
        echo -e "${RED}HATA: Gerekli dosya eksik: $req${NC}"
        exit 1
    fi
done

RAW_VERSION="$(grep -oE 'CEBIRCI_VERSION[[:space:]]*=[[:space:]]*["'\''][vV]?[0-9]+(\.[0-9]+)*["'\'']' "$MAIN_HTML" | head -n 1 | sed -E 's/.*["'\''][vV]?([^"'\'']+)["'\''].*/\1/' || true)"
if [ -z "$RAW_VERSION" ]; then
    echo -e "${RED}HATA: $MAIN_HTML içinde CEBIRCI_VERSION tanımı bulunamadı!${NC}"
    exit 1
fi

if [ "${SKIP_VERSION_BUMP:-0}" != "1" ]; then
    NEW_RAW_VERSION="$(python3 - "$MAIN_HTML" "$RAW_VERSION" <<'PY'
import os, re, sys
html_path, cur = sys.argv[1:3]
parts = [int(x) for x in cur.split('.')]
parts[-1] += 1
new_ver = '.'.join(str(x) for x in parts)
txt = open(html_path, 'r', encoding='utf-8').read()
txt = re.sub(
    r'(CEBIRCI_VERSION\s*=\s*["\'])[vV]?[0-9]+(?:\.[0-9]+)*(["\'])',
    rf'\g<1>{new_ver}\2',
    txt, count=1
)
txt = re.sub(
    r'(<span class="brand-version js-app-version">)[^<]*(</span>)',
    rf'\g<1>v{new_ver}\2',
    txt, count=1
)
txt = re.sub(
    r'(<strong id="upd-current-ver">)[^<]*(</strong>)',
    rf'\g<1>v{new_ver}\2',
    txt, count=1
)
tmp = html_path + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    f.write(txt)
os.replace(tmp, html_path)
print(new_ver)
PY
)"
    echo -e "${CYAN}✓ Sürüm artırıldı: v${RAW_VERSION} -> v${NEW_RAW_VERSION}${NC}"
    RAW_VERSION="$NEW_RAW_VERSION"
fi

if [[ "$RAW_VERSION" =~ ^[0-9]+$ ]]; then
    VERSION="${RAW_VERSION}.0.0"
elif [[ "$RAW_VERSION" =~ ^[0-9]+\.[0-9]+$ ]]; then
    VERSION="${RAW_VERSION}.0"
else
    VERSION="$RAW_VERSION"
fi

echo -e "${GREEN}### CEBİRCİ KELEBEK v${RAW_VERSION} (Paket Sürümü: ${VERSION}) ###${NC}"
for komut in node npm rsync zip wine curl 7z python3; do
    if ! command -v "$komut" >/dev/null 2>&1; then
        echo -e "${RED}HATA: $komut bulunamadı.${NC}"
        exit 1
    fi
done
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22 || (a===22 && b>=12) ? 0 : 1)'; then
    echo -e "${RED}HATA: Node.js 22.12+ gerekli. Kurulu: $(node -v)${NC}"
    exit 1
fi

HAS_JAVA=0
command -v java >/dev/null 2>&1 && HAS_JAVA=1

SDK_CANDIDATES=(
    "${ANDROID_SDK_ROOT:-}"
    "${ANDROID_HOME:-}"
    "$SDK_ROOT_DIR/android-sdk"
    "$HOME/Android/Sdk"
)
ANDROID_HOME=""
SDKMANAGER=""
for sdk_candidate in "${SDK_CANDIDATES[@]}"; do
    if [ -n "$sdk_candidate" ] && [ -d "$sdk_candidate/platforms" ] && [ -d "$sdk_candidate/build-tools" ]; then
        ANDROID_HOME="$(cd -- "$sdk_candidate" && pwd)"
        break
    fi
done
if [ -n "$ANDROID_HOME" ]; then
    export ANDROID_HOME
    export ANDROID_SDK_ROOT="$ANDROID_HOME"
    SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
    [ ! -x "$SDKMANAGER" ] && SDKMANAGER=$(find "$ANDROID_HOME/cmdline-tools" -type f -name sdkmanager -print -quit 2>/dev/null || true)
    [ -d "$ANDROID_HOME/platform-tools" ] && PATH="$PATH:$ANDROID_HOME/platform-tools"
    [ -d "$ANDROID_HOME/cmdline-tools/latest/bin" ] && PATH="$PATH:$ANDROID_HOME/cmdline-tools/latest/bin"
    for gradle_bin in "$GRADLE_STANDALONE_DIR/bin" "$SDK_ROOT_DIR/gradle-8.9/bin" "$HOME/Android/gradle/bin"; do
        if [ -x "$gradle_bin/gradle" ]; then
            PATH="$PATH:$gradle_bin"
            break
        fi
    done
    export PATH
fi

# =========================================================
# BÖLÜM 1: MASAÜSTÜ (LINUX APPIMAGE + WINDOWS PORTABLE ZIP)
# =========================================================
echo -e "${GREEN}--- MASAÜSTÜ SÜRÜMLERİ HAZIRLANIYOR ---${NC}"
mkdir -p "$BUILD_DIR"
rsync -a --delete \
    --exclude "$BUILD_DIR" --exclude "$APK_DIR" --exclude "node_modules" \
    --exclude ".paketleme-araclari" --exclude ".git" --exclude ".github" \
    --exclude "build" --exclude "store-builder.json" --exclude "dist" \
    --exclude "*.AppImage" --exclude "*.appimage" --exclude "*.exe" \
    --exclude "*.zip" --exclude "*.apk" --exclude "derle.sh" \
    --exclude "Derle.desktop" --exclude "*.svg" --exclude ".gitignore" \
    . "$BUILD_DIR"

cd "$BUILD_DIR"

mkdir -p build/icons resources_extra scripts
cp "$ICON_FILE" build/icon.png
cp "$ICON_FILE" build/icons/512x512.png
cp "$ICON_FILE" "resources_extra/$ICON_FILE"

cat > scripts/afterPack.js <<'EOF'
const fs = require('fs');
const path = require('path');
const KEEP_LOCALES = new Set(['tr.pak', 'en-US.pak']);

function unlinkIfExists(filePath) {
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const sz = fs.statSync(filePath).size;
      fs.unlinkSync(filePath);
      return sz;
    }
  } catch (_) {}
  return 0;
}

exports.default = async function afterPack(context) {
  const outDir = context.appOutDir;
  let removed = 0;
  let savedBytes = 0;

  const localesDir = path.join(outDir, 'locales');
  if (fs.existsSync(localesDir)) {
    for (const entry of fs.readdirSync(localesDir)) {
      if (KEEP_LOCALES.has(entry)) continue;
      const bytes = unlinkIfExists(path.join(localesDir, entry));
      if (bytes > 0) {
        removed++;
        savedBytes += bytes;
      }
    }
  }

  for (const bloat of ['LICENSES.chromium.html', 'LICENSE.electron.txt', 'LICENSE', 'version']) {
    const bytes = unlinkIfExists(path.join(outDir, bloat));
    if (bytes > 0) {
      removed++;
      savedBytes += bytes;
    }
  }

  const defaultApp = path.join(outDir, 'resources', 'default_app.asar');
  const defaultAppBytes = unlinkIfExists(defaultApp);
  if (defaultAppBytes > 0) {
    removed++;
    savedBytes += defaultAppBytes;
  }

  for (const entry of fs.readdirSync(outDir)) {
    if (entry.endsWith('.pdb') || entry.endsWith('.map')) {
      const bytes = unlinkIfExists(path.join(outDir, entry));
      if (bytes > 0) {
        removed++;
        savedBytes += bytes;
      }
    }
  }

  const savedMb = (savedBytes / (1024 * 1024)).toFixed(2);
  console.log(`[afterPack] ${context.electronPlatformName}: ${removed} gereksiz dosya temizlendi (${savedMb} MB ham alan kazanıldı).`);
};
EOF

cat > package.json <<EOF
{
  "name": "$APP_SLUG",
  "version": "$VERSION",
  "main": "main.js",
  "scripts": { "dist": "electron-builder --linux --x64" },
  "build": {
    "appId": "$APP_ID",
    "productName": "$APP_NAME",
    "asar": true,
    "asarUnpack": ["vendor/solver/highs.wasm"],
    "afterPack": "scripts/afterPack.js",
    "files": [
      "**/*",
      "!.paketleme-araclari/**",
      "!build/**",
      "!resources_extra/**",
      "!scripts/**",
      "!package-lock.json",
      "!.gitignore",
      "!cebirci-kelebek.svg",
      "!**/*.ts",
      "!**/*.d.ts",
      "!**/*.map",
      "!**/*.md"
    ],
    "extraResources": [ { "from": "resources_extra", "to": "resources_extra" } ],
    "directories": { "output": "dist" },
    "linux": { "target": ["AppImage"], "icon": "build/icons", "executableName": "$APP_SLUG", "category": "Education" },
    "win": { "target": ["dir"], "icon": "build/icon.png" }
  }
}
EOF

echo "-> Electron bağımlılıkları kuruluyor..."
npm install --no-audit --no-fund --save-dev --save-exact "electron@$ELECTRON_VERSION" "electron-builder@$ELECTRON_BUILDER_VERSION"
npm install --no-audit --no-fund --save-dev javascript-obfuscator

cat > scripts/obfuscate_bundle.js <<'OBSJS'
const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const SKIP_BASENAMES = new Set([
  'xlsx.full.min.js',
  'chart.umd.min.js',
  'chartjs-plugin-datalabels.min.js',
  'highs-loader.js',
  'type-solver.js'
]);

const OPTIONS = {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  selfDefending: false,
  stringArray: false,
  splitStrings: false
};

for (const filePath of process.argv.slice(2)) {
  if (!fs.existsSync(filePath)) continue;
  const base = path.basename(filePath);
  if (SKIP_BASENAMES.has(base)) continue;
  const content = fs.readFileSync(filePath, 'utf8');
  if (filePath.endsWith('.js')) {
    try {
      const obf = JavaScriptObfuscator.obfuscate(content, OPTIONS).getObfuscatedCode();
      fs.writeFileSync(filePath, obf, 'utf8');
    } catch (e) {
      console.warn('Obfuscate JS skip:', filePath, e.message);
    }
  } else if (filePath.endsWith('.html')) {
    const out = content.replace(/<script(?![^>]*\bsrc\s*=)([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, body) => {
      if (!body || !body.trim()) return m;
      try {
        const obf = JavaScriptObfuscator.obfuscate(body, OPTIONS).getObfuscatedCode().replace(/<\/script/gi, '<\\/script');
        return `<script${attrs}>${obf}</script>`;
      } catch (e) {
        console.warn('Obfuscate inline script skip:', filePath, e.message);
        return m;
      }
    });
    fs.writeFileSync(filePath, out, 'utf8');
  }
}
OBSJS

echo "-> Kaynak JS/HTML dosyaları koruma amaçlı karıştırılıyor..."
node scripts/obfuscate_bundle.js \
    main.js preload.js shell.js backup-engine.js apps/registry.js vendor/cebirci-platform-bridge.js vendor/cebirci-roster.js vendor/cebirci-school-pool.js \
    index.html apps/kelebek.html

echo "-> Linux AppImage paketleniyor..."
npm run dist

echo "-> Windows klasör paketi hazırlanıyor..."
WINDOWS_STAGING_DIR=$(mktemp -d "${TMPDIR:-/tmp}/cebirci-kelebek-win.XXXXXX")
rsync -a --exclude dist --exclude node_modules "$PWD/" "$WINDOWS_STAGING_DIR/"

(
    cd "$WINDOWS_STAGING_DIR"
    npm install --no-audit --no-fund --save-dev --save-exact "electron@$ELECTRON_VERSION" "electron-builder@$ELECTRON_BUILDER_VERSION"
    npx electron-builder --win dir --x64
)

python3 - "$WINDOWS_STAGING_DIR/dist/win-unpacked" <<'PY'
import array, glob, os, struct, sys

unpacked_dir = sys.argv[1]
for exe_path in sorted(glob.glob(os.path.join(unpacked_dir, "*.exe"))):
    with open(exe_path, "r+b") as f:
        hdr = f.read(4096)
        if len(hdr) < 0x40 or hdr[:2] != b"MZ":
            continue
        e_lfanew = struct.unpack_from("<I", hdr, 0x3C)[0]
        if e_lfanew + 92 > len(hdr):
            f.seek(0)
            hdr = f.read(e_lfanew + 96)
        if hdr[e_lfanew:e_lfanew + 4] != b"PE\x00\x00":
            continue
        opt_off = e_lfanew + 24
        magic = struct.unpack_from("<H", hdr, opt_off)[0]
        if magic not in (0x10B, 0x20B):
            continue
        checksum_off = opt_off + 64
        f.seek(checksum_off)
        f.write(b"\x00\x00\x00\x00")
        f.flush()

        file_len = os.path.getsize(exe_path)
        total = 0
        f.seek(0)
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            if len(chunk) % 2:
                chunk += b"\x00"
            arr = array.array("H")
            arr.frombytes(chunk)
            if sys.byteorder != "little":
                arr.byteswap()
            total += sum(arr)
            while total > 0xFFFF:
                total = (total & 0xFFFF) + (total >> 16)
        while total > 0xFFFF:
            total = (total & 0xFFFF) + (total >> 16)
        checksum = (total + file_len) & 0xFFFFFFFF
        f.seek(checksum_off)
        f.write(struct.pack("<I", checksum))
        print(f"[pe-checksum] {os.path.basename(exe_path)} -> 0x{checksum:08x}")
PY

rm -rf -- "$SCRIPT_DIR/$BUILD_DIR/dist/win-unpacked"
cp -a "$WINDOWS_STAGING_DIR/dist/win-unpacked" "$SCRIPT_DIR/$BUILD_DIR/dist/win-unpacked"
rm -rf -- "$WINDOWS_STAGING_DIR"
WINDOWS_STAGING_DIR=""
cd "$SCRIPT_DIR"

# =========================================================
# BÖLÜM 2: MOBİL (ANDROID CORDOVA RELEASE APK)
# =========================================================
ANDROID_BUILD_SUCCESS=0
if [ "$HAS_JAVA" -eq 1 ] && [ -n "$ANDROID_HOME" ]; then
    echo -e "${GREEN}--- ANDROID APK HAZIRLANIYOR ---${NC}"
    if { [ ! -d "$ANDROID_HOME/platforms/android-36" ] || [ ! -d "$ANDROID_HOME/build-tools/36.0.0" ]; } && [ -x "$SDKMANAGER" ]; then
        yes | "$SDKMANAGER" --sdk_root="$ANDROID_HOME" "platforms;android-36" "build-tools;36.0.0" || true
    fi

    if [ -d "$ANDROID_HOME/platforms/android-36" ] && [ -d "$ANDROID_HOME/build-tools/36.0.0" ]; then
        NPM_GLOBAL_BIN="$(npm prefix -g 2>/dev/null)/bin"
        if [ -d "$NPM_GLOBAL_BIN" ] && [[ ":$PATH:" != *":$NPM_GLOBAL_BIN:"* ]]; then
            export PATH="$NPM_GLOBAL_BIN:$PATH"
        fi
        if ! command -v cordova >/dev/null 2>&1; then
            npm install -g cordova
            NPM_GLOBAL_BIN="$(npm prefix -g 2>/dev/null)/bin"
            if [ -d "$NPM_GLOBAL_BIN" ] && [[ ":$PATH:" != *":$NPM_GLOBAL_BIN:"* ]]; then
                export PATH="$NPM_GLOBAL_BIN:$PATH"
            fi
            hash -r 2>/dev/null || true
        fi

        if [ ! -f "$APK_DIR/config.xml" ]; then
            cordova create "$APK_DIR" "$APP_ID" "$APP_NAME"
        fi
        cd "$APK_DIR"
        npm install --no-audit --no-fund
        CDV_MAJOR="$(node -e "try{const v=require('./node_modules/cordova-android/package.json').version;console.log(parseInt(v.split('.')[0],10)||0)}catch(e){console.log(0)}")"
        if [ ! -d platforms/android ] || [ "$CDV_MAJOR" -lt 15 ] || ! node -e "require.resolve('cordova-android')" >/dev/null 2>&1; then
            rm -rf -- platforms/android
            npm uninstall cordova-android >/dev/null 2>&1 || true
            cordova platform add android@15.1.0
        fi

        rm -rf www/*
        rsync -a \
            --exclude "$BUILD_DIR" --exclude "$APK_DIR" --exclude "node_modules" \
            --exclude ".paketleme-araclari" --exclude ".git" --exclude ".github" \
            --exclude "build" --exclude "store-builder.json" --exclude "PRIVACY.md" \
            --exclude "LICENSE" --exclude "THIRD_PARTY_LICENSES.md" --exclude "README.md" \
            --exclude ".gitignore" --exclude "dist" \
            --exclude "*.AppImage" --exclude "*.appimage" --exclude "*.exe" \
            --exclude "*.zip" --exclude "*.apk" --exclude "derle.sh" \
            --exclude "Derle.desktop" --exclude "*.svg" \
            --exclude "main.js" --exclude "preload.js" --exclude "package.json" --exclude "package-lock.json" \
            ../. www/
        cp "../$ICON_FILE" "www/icon.png"

        node "../$BUILD_DIR/scripts/obfuscate_bundle.js" \
            www/shell.js www/backup-engine.js www/apps/registry.js www/vendor/cebirci-platform-bridge.js www/vendor/cebirci-roster.js www/vendor/cebirci-school-pool.js \
            www/index.html www/apps/kelebek.html

        python3 - "$VERSION" <<'PY'
import sys, xml.etree.ElementTree as ET
version = sys.argv[1]
ET.register_namespace('', 'http://www.w3.org/ns/widgets')
ET.register_namespace('cdv', 'http://cordova.apache.org/ns/1.0')
ET.register_namespace('android', 'http://schemas.android.com/apk/res/android')
tree = ET.parse('config.xml')
root = tree.getroot()
root.set('version', version)
def set_pref(name, value):
    for p in root.findall('{http://www.w3.org/ns/widgets}preference'):
        if p.get('name') == name:
            p.set('value', value)
            return
    p = ET.SubElement(root, '{http://www.w3.org/ns/widgets}preference')
    p.set('name', name)
    p.set('value', value)

set_pref('Scheme', 'https')
set_pref('Hostname', 'localhost')
set_pref('Orientation', 'default')
set_pref('AndroidLaunchMode', 'singleTask')

if not any(i.get('src') == 'www/icon.png' for i in root.findall('{http://www.w3.org/ns/widgets}icon')):
    ic = ET.SubElement(root, '{http://www.w3.org/ns/widgets}icon')
    ic.set('src', 'www/icon.png')

if not any(n.get('href') == 'https://localhost/*' for n in root.findall('{http://www.w3.org/ns/widgets}allow-navigation')):
    nav = ET.SubElement(root, '{http://www.w3.org/ns/widgets}allow-navigation')
    nav.set('href', 'https://localhost/*')

tree.write('config.xml', encoding='utf-8', xml_declaration=True)
PY

        printf 'sdk.dir=%s\n' "$ANDROID_HOME" > platforms/android/local.properties
        python3 - <<'PY'
from pathlib import Path
p = Path("platforms/android/gradle.properties")
lines = p.read_text(encoding="utf-8").splitlines() if p.exists() else []
settings = {
    "cdvCompileSdkVersion": "36",
    "cdvTargetSdkVersion": "36",
    "android.useAndroidX": "true",
    "android.enableJetifier": "true",
}
out = []
seen = set()
for line in lines:
    key = line.split("=", 1)[0].strip()
    if key in settings:
        out.append(f"{key}={settings[key]}")
        seen.add(key)
    else:
        out.append(line)
for k, v in settings.items():
    if k not in seen:
        out.append(f"{k}={v}")
p.write_text("\n".join(out) + "\n", encoding="utf-8")
PY

        apk_yap_prepare_release_keystore "cebirci-ogretmen" "cebirci-ogretmen" "CN=Cebirci Ogretmen,O=Cebirci,C=TR"

        cat > platforms/android/app/build-extras.gradle <<'GRADLE'
android {
    buildTypes {
        release {
            minifyEnabled true
            shrinkResources false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}
GRADLE

        cat > platforms/android/app/proguard-rules.pro <<'PROGUARD'
-keep class org.apache.cordova.** { *; }
-keep class com.cebirci.ogretmen.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn org.apache.cordova.**
-repackageclasses 'o'
-allowaccessmodification
-renamesourcefileattribute 'S'
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int i(...);
    public static int w(...);
    public static int d(...);
    public static int e(...);
    public static int wtf(...);
}
PROGUARD

        JAVA_PKG_DIR="platforms/android/app/src/main/java/com/cebirci/ogretmen"
        mkdir -p "$JAVA_PKG_DIR"

        python3 - "$JAVA_PKG_DIR/Vault.java" "$APP_ID" <<'PY'
import os, re, subprocess, sys
out_path, app_id = sys.argv[1:3]
ks = os.environ["KEYSTORE_PATH"]
sp = os.environ["STORE_PASSWORD"]
alias = os.environ["KEY_ALIAS"]
res = subprocess.run(
    ["keytool", "-list", "-v", "-keystore", ks, "-storepass", sp, "-alias", alias],
    capture_output=True, text=True, check=True
)
m = re.search(r'SHA256:\s*([0-9A-Fa-f:]+)', res.stdout)
if not m:
    raise SystemExit("SHA256 parmak izi okunamadı")
sha = m.group(1).replace(":", "").lower()

def encode(text, salt):
    raw = text.encode("utf-8")
    vals = []
    for i, b in enumerate(raw):
        k = ((salt + i * 31) ^ (salt >> 3) ^ 0x5A) & 0xFF
        x = b ^ k
        if x >= 128:
            x -= 256
        vals.append(str(x))
    return ", ".join(vals)

pkg_bytes = encode(app_id, 0x1E4B)
sha_bytes = encode(sha, 0x2F5D)

java = f"""package com.cebirci.ogretmen;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;

final class Vault {{
    private static final ConcurrentHashMap<Integer, String> CACHE = new ConcurrentHashMap<>();
    private Vault() {{}}
    private static String get(int id, int salt, byte[] encoded) {{
        String existing = CACHE.get(id);
        if (existing != null) return existing;
        String decoded = decode(encoded, salt);
        CACHE.putIfAbsent(id, decoded);
        return decoded;
    }}
    private static String decode(byte[] encoded, int salt) {{
        byte[] out = new byte[encoded.length];
        for (int i = 0; i < encoded.length; i++) {{
            int k = ((salt + i * 31) ^ (salt >>> 3) ^ 0x5A) & 0xFF;
            out[i] = (byte) ((encoded[i] & 0xFF) ^ k);
        }}
        return new String(out, StandardCharsets.UTF_8);
    }}
    static String expectedPackage() {{
        return get(0, 0x1E4B, new byte[]{{{pkg_bytes}}});
    }}
    static String expectedCertSha256() {{
        return get(1, 0x2F5D, new byte[]{{{sha_bytes}}});
    }}
}}
"""
with open(out_path, "w", encoding="utf-8") as f:
    f.write(java)
PY

        cat > "$JAVA_PKG_DIR/AppIntegrityGuard.java" <<'JAVA'
package com.cebirci.ogretmen;

import android.content.Context;
import android.content.pm.ApplicationInfo;

final class AppIntegrityGuard {
    private AppIntegrityGuard() {}

    static boolean verify(Context context) {
        if ((context.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            return true;
        }
        try {
            // Google Play App Signing re-signs the distributed APK with Google's key,
            // so comparing against the local upload keystore SHA-256 closes Play installs.
            String pkg = context.getPackageName();
            return Vault.expectedPackage().equals(pkg);
        } catch (Throwable ignored) {
            return true;
        }
    }
}
JAVA

        cat > "$JAVA_PKG_DIR/CebirciAndroidBridge.java" <<'JAVA'
package com.cebirci.ogretmen;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class CebirciAndroidBridge {
    private static final int REQ_SAF_CREATE = 41001;
    private static final int REQ_SAF_OPEN = 41002;
    private static final int MAX_READ_BYTES = 64 * 1024 * 1024;

    private final Activity activity;
    private final WebView webView;
    private WebView printWebView;
    private volatile byte[] pendingSafWriteBytes;
    private volatile String pendingSafCallbackId;
    private final ConcurrentHashMap<String, String> readResults = new ConcurrentHashMap<>();

    public CebirciAndroidBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    @JavascriptInterface
    public boolean hasSafSupport() {
        return true;
    }

    @JavascriptInterface
    public String consumeSafReadResult(final String token) {
        if (token == null) return "";
        String val = readResults.remove(token);
        return val == null ? "" : val;
    }

    @JavascriptInterface
    public void saveBackupSaf(final String callbackId, final String fileName, final String jsonText) {
        String safeName = sanitizeJsonFileName(fileName);
        byte[] bytes = (jsonText == null ? "" : jsonText).getBytes(StandardCharsets.UTF_8);
        pendingSafWriteBytes = bytes;
        pendingSafCallbackId = callbackId;

        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, safeName);
                activity.startActivityForResult(intent, REQ_SAF_CREATE);
            } catch (Throwable err) {
                pendingSafWriteBytes = null;
                pendingSafCallbackId = null;
                dispatchError(callbackId, err.getMessage());
            }
        });
    }

    @JavascriptInterface
    public void openBackupSaf(final String callbackId) {
        pendingSafCallbackId = callbackId;
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                // Bazi Android OEM dosya yoneticileri EXTRA_MIME_TYPES verildiginde
                // .json dosyalarini pasif gosterebiliyor; tum dosyalar acilip okuma sonrasi JSON dogrulanir.
                intent.setType("*/*");
                activity.startActivityForResult(intent, REQ_SAF_OPEN);
            } catch (Throwable err) {
                pendingSafCallbackId = null;
                dispatchError(callbackId, err.getMessage());
            }
        });
    }

    public boolean handleActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_SAF_CREATE) {
            final String cbId = pendingSafCallbackId;
            final byte[] bytes = pendingSafWriteBytes;
            pendingSafCallbackId = null;
            pendingSafWriteBytes = null;

            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                dispatchCanceled(cbId);
                return true;
            }
            final Uri uri = data.getData();
            new Thread(() -> {
                try {
                    ContentResolver resolver = activity.getContentResolver();
                    OutputStream out = null;
                    try {
                        out = resolver.openOutputStream(uri, "wt");
                    } catch (Throwable ignored) {
                        out = resolver.openOutputStream(uri);
                    }
                    if (out == null) {
                        throw new IllegalStateException("Dosya yazma akışı açılamadı.");
                    }
                    try (OutputStream stream = out) {
                        if (bytes != null) stream.write(bytes);
                        stream.flush();
                    }
                    String displayName = resolveDisplayName(resolver, uri, "yedek.json");
                    JSONObject payload = new JSONObject();
                    payload.put("ok", true);
                    payload.put("name", displayName);
                    dispatchJsCallback(cbId, payload);
                } catch (Throwable err) {
                    dispatchError(cbId, err.getMessage());
                }
            }).start();
            return true;
        }

        if (requestCode == REQ_SAF_OPEN) {
            final String cbId = pendingSafCallbackId;
            pendingSafCallbackId = null;

            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                dispatchCanceled(cbId);
                return true;
            }
            final Uri uri = data.getData();
            new Thread(() -> {
                try {
                    ContentResolver resolver = activity.getContentResolver();
                    String text;
                    try (InputStream is = resolver.openInputStream(uri)) {
                        if (is == null) {
                            throw new IllegalStateException("Dosya okuma akışı açılamadı.");
                        }
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384];
                        int total = 0;
                        int n;
                        while ((n = is.read(buf)) != -1) {
                            total += n;
                            if (total > MAX_READ_BYTES) {
                                throw new IllegalStateException("Yedek dosyası çok büyük (64 MB sınırı).");
                            }
                            baos.write(buf, 0, n);
                        }
                        text = new String(baos.toByteArray(), StandardCharsets.UTF_8);
                    }
                    if (!text.isEmpty() && text.charAt(0) == '\uFEFF') {
                        text = text.substring(1);
                    }
                    String token = UUID.randomUUID().toString();
                    readResults.put(token, text);
                    String displayName = resolveDisplayName(resolver, uri, "yedek.json");
                    JSONObject payload = new JSONObject();
                    payload.put("ok", true);
                    payload.put("token", token);
                    payload.put("name", displayName);
                    dispatchJsCallback(cbId, payload);
                } catch (Throwable err) {
                    dispatchError(cbId, err.getMessage());
                }
            }).start();
            return true;
        }

        return false;
    }

    private String sanitizeJsonFileName(String fileName) {
        String safe = (fileName == null || fileName.trim().isEmpty())
            ? "Cebirci_Kelebek_Yedek.json"
            : fileName.trim().replaceAll("[\\\\/:*?\"<>|]", "_");
        if (!safe.toLowerCase().endsWith(".json")) {
            safe = safe + ".json";
        }
        return safe;
    }

    private String resolveDisplayName(ContentResolver resolver, Uri uri, String fallback) {
        Cursor cursor = null;
        try {
            cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name;
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (cursor != null) {
                try { cursor.close(); } catch (Throwable ignored) {}
            }
        }
        return fallback;
    }

    private void dispatchCanceled(String callbackId) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("ok", false);
            payload.put("canceled", true);
            dispatchJsCallback(callbackId, payload);
        } catch (Throwable ignored) {}
    }

    private void dispatchError(String callbackId, String message) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("ok", false);
            payload.put("error", message == null ? "Bilinmeyen hata" : message);
            dispatchJsCallback(callbackId, payload);
        } catch (Throwable ignored) {}
    }

    private void dispatchJsCallback(final String callbackId, final JSONObject payload) {
        if (callbackId == null || webView == null) return;
        final String js = "window.__cebirciAndroidCb && window.__cebirciAndroidCb("
            + JSONObject.quote(callbackId) + "," + payload.toString() + ");";
        activity.runOnUiThread(() -> {
            try {
                webView.evaluateJavascript(js, null);
            } catch (Throwable ignored) {}
        });
    }

    @JavascriptInterface
    public boolean isPlayStoreInstall() {
        try {
            String pkg = activity.getPackageName();
            String installer;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                installer = activity.getPackageManager().getInstallSourceInfo(pkg).getInstallingPackageName();
            } else {
                installer = activity.getPackageManager().getInstallerPackageName(pkg);
            }
            return "com.android.vending".equals(installer);
        } catch (Throwable ignored) {
            return false;
        }
    }

    @JavascriptInterface
    public void openExternal(final String url) {
        if (url == null) return;
        if (!url.startsWith("https://") && !url.startsWith("http://")) return;
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                activity.startActivity(intent);
            } catch (Throwable ignored) {}
        });
    }

    @JavascriptInterface
    public void saveFile(final String fileName, final String mimeType, final String base64Data) {
        try {
            String safeName = (fileName == null || fileName.trim().isEmpty())
                ? "cebirci-dosya.json"
                : fileName.replaceAll("[\\\\/:*?\"<>|]", "_");
            String mime = (mimeType == null || mimeType.trim().isEmpty())
                ? "application/octet-stream"
                : mimeType;
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = activity.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CebirciKelebek");
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out != null) out.write(bytes);
                    }
                    showToast("Kaydedildi: İndirilenler/CebirciKelebek/" + safeName);
                    return;
                }
            }
            File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir != null && !dir.exists()) dir.mkdirs();
            File outFile = new File(dir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
            }
            showToast("Kaydedildi: " + outFile.getAbsolutePath());
        } catch (Throwable err) {
            showToast("Dosya kaydedilemedi.");
        }
    }

    @JavascriptInterface
    public void printHtml(final String title, final String html) {
        activity.runOnUiThread(() -> {
            try {
                WebView wv = new WebView(activity);
                WebSettings ws = wv.getSettings();
                ws.setJavaScriptEnabled(true);
                ws.setAllowFileAccess(false);
                printWebView = wv;

                wv.setWebViewClient(new WebViewClient() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        Uri u = request.getUrl();
                        if (u != null && "localhost".equals(u.getHost())) {
                            String path = u.getPath();
                            if (path != null && path.startsWith("/")) path = path.substring(1);
                            try {
                                InputStream is = activity.getAssets().open("www/" + path);
                                String mime = path.endsWith(".js") ? "application/javascript"
                                    : path.endsWith(".css") ? "text/css"
                                    : path.endsWith(".png") ? "image/png"
                                    : "application/octet-stream";
                                return new WebResourceResponse(mime, "UTF-8", is);
                            } catch (Throwable ignored) {}
                        }
                        return super.shouldInterceptRequest(view, request);
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        new Handler(Looper.getMainLooper()).postDelayed(() -> {
                            try {
                                PrintManager pm = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                                if (pm == null) return;
                                String rawName = (title == null || title.trim().isEmpty()) ? "Cebirci_Kelebek_Rapor" : title;
                                String jobName = rawName
                                    .replace(":", "-")
                                    .replace("/", "-")
                                    .replace("\\", "-")
                                    .replaceAll("[*?\"<>|]", "_")
                                    .replaceAll("\\s+", " ")
                                    .trim();
                                if (jobName.isEmpty()) jobName = "Cebirci_Kelebek_Rapor";
                                boolean isLandscape = html != null && html.toLowerCase().contains("landscape");
                                PrintAttributes.MediaSize mediaSize = isLandscape
                                    ? PrintAttributes.MediaSize.ISO_A4.asLandscape()
                                    : PrintAttributes.MediaSize.ISO_A4.asPortrait();
                                PrintAttributes attrs = new PrintAttributes.Builder()
                                    .setMediaSize(mediaSize)
                                    .build();
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(jobName);
                                pm.print(jobName, adapter, attrs);
                            } catch (Throwable ignored) {
                                showToast("Yazdırma başlatılamadı.");
                            }
                        }, 700);
                    }
                });

                wv.loadDataWithBaseURL("https://localhost/apps/", html == null ? "" : html, "text/html", "UTF-8", null);
            } catch (Throwable err) {
                showToast("Yazdırma hazırlanamadı.");
            }
        });
    }

    private void showToast(final String msg) {
        activity.runOnUiThread(() -> Toast.makeText(activity, msg, Toast.LENGTH_LONG).show());
    }
}
JAVA

        cat > "$JAVA_PKG_DIR/MainActivity.java" <<'JAVA'
package com.cebirci.ogretmen;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.webkit.WebView;
import org.apache.cordova.*;

public class MainActivity extends CordovaActivity {
    private CebirciAndroidBridge androidBridge;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        boolean isDebuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(isDebuggable);

        Bundle extras = getIntent().getExtras();
        if (extras != null && extras.getBoolean("cdvStartInBackground", false)) {
            moveTaskToBack(true);
        }
        loadUrl(launchUrl);
        if (appView != null && appView.getEngine() != null && appView.getEngine().getView() instanceof WebView) {
            WebView wv = (WebView) appView.getEngine().getView();
            androidBridge = new CebirciAndroidBridge(this, wv);
            wv.addJavascriptInterface(androidBridge, "CebirciAndroid");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (androidBridge != null && androidBridge.handleActivityResult(requestCode, resultCode, data)) {
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }
}
JAVA

        echo "-> Release APK ve AAB derleniyor..."
        export _JAVA_OPTIONS="-Xmx3072M"
        if cordova build android --release -- \
            --keystore="$KEYSTORE_PATH" \
            --storePassword="$STORE_PASSWORD" \
            --alias="$KEY_ALIAS" \
            --password="$KEY_PASSWORD" \
            --packageType=apk; then
            ANDROID_BUILD_SUCCESS=1
            echo -e "${GREEN}Android Release APK derlemesi tamamlandı.${NC}"
            if cordova build android --release -- \
                --keystore="$KEYSTORE_PATH" \
                --storePassword="$STORE_PASSWORD" \
                --alias="$KEY_ALIAS" \
                --password="$KEY_PASSWORD" \
                --packageType=bundle; then
                echo -e "${GREEN}Android Release AAB (Google Play) derlemesi tamamlandı.${NC}"
            else
                echo -e "${YELLOW}UYARI: Android AAB derlemesi başarısız oldu.${NC}"
            fi
        else
            echo -e "${YELLOW}UYARI: Android derlemesi başarısız oldu.${NC}"
        fi
        cd "$SCRIPT_DIR"
    else
        echo -e "${YELLOW}Android SDK 36 bulunamadı; APK adımı atlandı.${NC}"
    fi
else
    echo -e "${YELLOW}Java veya Android SDK eksik; APK adımı atlandı.${NC}"
fi

# =========================================================
# BÖLÜM 3: YAYIN KLASÖRÜNE ÇIKTI TOPLAMA
# =========================================================
mkdir -p "$FINAL_DIR"
rm -f -- "$FINAL_DIR/cebirci-kelebek.appimage" \
    "$FINAL_DIR/cebirci-kelebek.zip" \
    "$FINAL_DIR/cebirci-kelebek.apk"

APPIMAGE_FILE=$(find "$BUILD_DIR/dist" -maxdepth 1 -name "*.AppImage" -print -quit 2>/dev/null || true)
if [ -f "$APPIMAGE_FILE" ]; then
    cp "$APPIMAGE_FILE" "$FINAL_DIR/cebirci-kelebek.appimage"
    chmod +x "$FINAL_DIR/cebirci-kelebek.appimage"
    echo -e "🐧 LINUX:   $FINAL_DIR/cebirci-kelebek.appimage"
fi

WINDOWS_UNPACKED="$BUILD_DIR/dist/win-unpacked"
if [ -d "$WINDOWS_UNPACKED" ]; then
    WINDOWS_ZIP="$FINAL_DIR/cebirci-kelebek.zip"
    WINDOWS_ZIP_TMP=$(mktemp -d "${TMPDIR:-/tmp}/cebirci-kelebek-zip.XXXXXX")
    cp -a "$WINDOWS_UNPACKED" "$WINDOWS_ZIP_TMP/Cebirci_Kelebek"
    rm -f -- "$WINDOWS_ZIP"
    (
        cd "$WINDOWS_ZIP_TMP"
        zip -q -r "$WINDOWS_ZIP" "Cebirci_Kelebek"
    )
    rm -rf -- "$WINDOWS_ZIP_TMP"
    echo -e "🪟 WINDOWS: $WINDOWS_ZIP"
fi

if [ "$ANDROID_BUILD_SUCCESS" -eq 1 ] && [ -d "$APK_DIR/platforms/android/app/build/outputs/apk/release" ]; then
    APK_SOURCE="$APK_DIR/platforms/android/app/build/outputs/apk/release/app-release.apk"
    [ ! -f "$APK_SOURCE" ] && APK_SOURCE=$(find "$APK_DIR/platforms/android/app/build/outputs/apk/release" -name '*.apk' -print -quit)
    if [ -f "$APK_SOURCE" ]; then
        cp "$APK_SOURCE" "$FINAL_DIR/cebirci-kelebek.apk"
        echo -e "🤖 ANDROID: $FINAL_DIR/cebirci-kelebek.apk"
    fi
fi

if [ "$ANDROID_BUILD_SUCCESS" -eq 1 ] && [ -d "$APK_DIR/platforms/android/app/build/outputs/bundle/release" ]; then
    AAB_SOURCE="$APK_DIR/platforms/android/app/build/outputs/bundle/release/app-release.aab"
    [ ! -f "$AAB_SOURCE" ] && AAB_SOURCE=$(find "$APK_DIR/platforms/android/app/build/outputs/bundle/release" -name '*.aab' -print -quit)
    if [ -f "$AAB_SOURCE" ]; then
        mkdir -p "$RELEASES_DIR/GooglePlay"
        cp "$AAB_SOURCE" "$RELEASES_DIR/GooglePlay/Cebirci_Kelebek.aab"
        echo -e "▶️  PLAY AAB: $RELEASES_DIR/GooglePlay/Cebirci_Kelebek.aab"
    fi
fi

VERSIONS_JSON="$FINAL_DIR/versions.json"
python3 - "$VERSIONS_JSON" "$RAW_VERSION" "${CEBIRCI_UPDATE_MESSAGE:-}" <<'PY'
import json, os, sys, datetime
json_path, version, env_msg = sys.argv[1:4]
default_msg = "Cebirci Öğretmen artık Cebirci Kelebek olarak güncellendi. Doğrudan Kelebek Dağıtım, çevrimdışı kullanım ve AES-256 şifreli yedekleme."
existing_msg = ""
if os.path.exists(json_path):
    try:
        with open(json_path, "r", encoding="utf-8") as f:
            old = json.load(f)
            if isinstance(old, dict):
                existing_msg = str(old.get("message") or "").strip()
    except Exception:
        pass

data = {
    "version": version,
    "message": env_msg.strip() or existing_msg or default_msg,
    "downloadAndroid": "https://github.com/Cebirci68/cebirci-kelebek/releases/latest/download/cebirci-kelebek.apk",
    "downloadLinux": "https://github.com/Cebirci68/cebirci-kelebek/releases/latest/download/cebirci-kelebek.appimage",
    "downloadWindows": "https://github.com/Cebirci68/cebirci-kelebek/releases/latest/download/cebirci-kelebek.zip",
    "releasePage": "https://github.com/Cebirci68/cebirci-kelebek/releases/latest",
    "repoUrl": "https://github.com/Cebirci68/cebirci-kelebek",
    "updatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
}
tmp = json_path + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write("\n")
os.replace(tmp, json_path)
PY
echo -e "📄 JSON:    $VERSIONS_JSON"

README_MD="$FINAL_DIR/README.md"
if [ -f "$README_MD" ] && [ -f "$VERSIONS_JSON" ]; then
python3 - "$README_MD" "$VERSIONS_JSON" <<'PY'
import json, os, re, sys
readme_path, json_path = sys.argv[1:3]
with open(json_path, "r", encoding="utf-8") as f:
    vdata = json.load(f)
block = (
    "<!-- CEBIRCI_VERSION_START -->\n"
    f"> **Güncel Sürüm:** `v{vdata.get('version', '')}` · **Tarih:** `{vdata.get('updatedAt', '')}`  \n"
    f"> **Sürüm Notu:** {vdata.get('message', '')}\n"
    "<!-- CEBIRCI_VERSION_END -->"
)
txt = open(readme_path, "r", encoding="utf-8").read()
new_txt, count = re.subn(
    r"<!-- CEBIRCI_VERSION_START -->[\s\S]*?<!-- CEBIRCI_VERSION_END -->",
    lambda _: block,
    txt,
    count=1,
)
if count:
    tmp = readme_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(new_txt)
    os.replace(tmp, readme_path)
    print("✓ README.md sürüm bloğu güncellendi.")
PY
fi

if [ -f "$FINAL_DIR/cebirci-kelebek.appimage" ] \
    && [ -f "$FINAL_DIR/cebirci-kelebek.apk" ] \
    && [ -f "$FINAL_DIR/cebirci-kelebek.zip" ]; then
    rm -rf -- "$BUILD_DIR/dist"
    echo "Geçici masaüstü dist klasörü temizlendi."
fi

echo ""
echo "------------------------------------------------"
echo "TÜM DOSYALARINIZ ŞURADA HAZIR:"
echo -e "${CYAN}📂 $FINAL_DIR${NC}"
echo "------------------------------------------------"
