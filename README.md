# Cebirci Kelebek

Okullar için tamamen çevrimdışı çalışan sınav dağıtım ve kelebek oturma planı uygulaması.

## Özellikler
- Excel / CSV öğrenci ve salon listelerini içe aktarma
- HiGHS çözücüsü (WebAssembly) ile dengeli kelebek oturma planı oluşturma
- Yerel şifreli yedekleme ve geri yükleme
- Yazdırmaya hazır salon ve gözetmen listeleri

## Derleme
- **Microsoft Store (`.appx`):** `.github/workflows/windows-store.yml` GitHub Actions iş akışı ile otomatik üretilir.
- **Yerel çoklu platform paketleme:** `derle.sh` betiği Linux AppImage, Windows taşınabilir ZIP ve Android APK çıktılarını üretir.

## Gizlilik ve Lisans
- Gizlilik Politikası: [PRIVACY.md](PRIVACY.md)
- Lisans: GNU GPL-3.0-only ([LICENSE](LICENSE))
- Üçüncü parti lisanslar: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
- Web sitesi: [cebirci.com.tr](https://cebirci.com.tr)
