// ios-store-check.mjs — App Store / TestFlight yüklemesini reddettiren şeyler.
//
// NEDEN AYRI BİR DENETİM
// TestFlight'a yükleme Xcode'da dakikalarca süren bir "Archive" ve ardından
// bir yükleme adımıdır. Aşağıdaki şeylerden biri eksikse yükleme DAKİKALAR
// SONRA, Apple'ın sunucusunda reddedilir ve hata metni çoğu zaman sebebi
// söylemez. Hepsi saniyeler içinde burada denetlenebilir.
//
//   1. Simgede ALFA KANALI. "Invalid large app icon ... can't be transparent
//      nor contain an alpha channel." En sık görülen ret sebebi; üstelik
//      simge ekranda gayet normal görünür.
//   2. Simge 1024×1024 değil.
//   3. ITSAppUsesNonExemptEncryption yok → App Store Connect her yüklemede
//      ihracat uyumu sorularını tekrar sorar.
//   4. Kullanılan bir izin için açıklama metni yok ya da boş → yükleme
//      reddedilir. Uygulama takvim, kamera, fotoğraf ve Face ID kullanıyor.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * PNG başlığını okur. Saf — testi var.
 * PNG'nin IHDR parçası sabit yerdedir: 16-24 genişlik/yükseklik, 25. bayt renk
 * tipi. Tip 4 (gri+alfa) ve 6 (RGB+alfa) alfa taşır; ayrıca palet tipinde
 * tRNS parçası şeffaflık ekler.
 */
export function pngBilgisi(bytes) {
  const b = bytes;
  if (!b || b.length < 26) return null;
  const imza = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (b[i] !== imza[i]) return null;
  const u32 = (o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const tip = b[25];
  let tRNS = false;
  // tRNS'i ararken tüm dosyayı taramak yerine baytlarda düz arama yeterli:
  // yanlış pozitif riski, şeffaf bir simgeyi kaçırma riskinden iyidir.
  for (let i = 8; i + 3 < b.length; i++) {
    if (b[i] === 0x74 && b[i + 1] === 0x52 && b[i + 2] === 0x4e && b[i + 3] === 0x53) { tRNS = true; break; }
  }
  return { en: u32(16), boy: u32(20), renkTipi: tip, alfa: tip === 4 || tip === 6 || tRNS };
}

/** Simge sorunları. Saf — testi var. */
export function simgeSorunlari(bilgi) {
  if (!bilgi) return ['Simge okunamadı (PNG değil ya da bozuk).'];
  const s = [];
  if (bilgi.alfa) s.push('Simgede ALFA KANALI var — App Store yüklemeyi reddeder. Saydamlığı kaldırıp düz zeminle yeniden kaydedin.');
  if (bilgi.en !== 1024 || bilgi.boy !== 1024) s.push(`Simge ${bilgi.en}x${bilgi.boy} — 1024x1024 olmalı.`);
  return s;
}

// Uygulamanın kullandığı izinler. Biri eklenip açıklaması unutulursa yükleme
// reddedilir; liste burada tek yerde durur.
export const ZORUNLU_ACIKLAMALAR = [
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSFaceIDUsageDescription',
  'NSCalendarsWriteOnlyAccessUsageDescription',
];

/** Info.plist sorunları. Saf — testi var. */
export function plistSorunlari(metin) {
  const s = [];
  const t = String(metin ?? '');
  if (!/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<(true|false)\/>/.test(t)) {
    s.push('ITSAppUsesNonExemptEncryption yok — App Store Connect her yüklemede ihracat uyumu soracak.');
  }
  for (const k of ZORUNLU_ACIKLAMALAR) {
    const m = t.match(new RegExp(`<key>${k}</key>\\s*<string>([\\s\\S]*?)</string>`));
    if (!m) s.push(`${k} yok — izin kullanılıyor ama açıklaması yazılmamış.`);
    else if (!m[1].trim()) s.push(`${k} BOŞ — Apple boş açıklamayı reddeder.`);
  }
  return s;
}

// --- CLI -------------------------------------------------------------------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const sorunlar = [];
  const simgeYolu = join(KOK, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  if (!existsSync(simgeYolu)) sorunlar.push(`Pazarlama simgesi yok: ${simgeYolu}`);
  else sorunlar.push(...simgeSorunlari(pngBilgisi(readFileSync(simgeYolu))));

  const plistYolu = join(KOK, 'ios/App/App/Info.plist');
  if (!existsSync(plistYolu)) sorunlar.push(`Info.plist yok: ${plistYolu}`);
  else sorunlar.push(...plistSorunlari(readFileSync(plistYolu, 'utf8')));

  console.log('\nTestFlight / App Store yukleme denetimi\n');
  if (!sorunlar.length) {
    console.log('  Tamam — yuklemeyi reddettirecek bilinen bir eksik yok.\n');
    process.exit(0);
  }
  for (const s of sorunlar) console.log(`  SORUN: ${s}`);
  console.log('\n  Bunlar duzeltilmeden Archive yapmayin: yukleme DAKIKALAR SONRA');
  console.log('  Apple sunucusunda reddedilir ve hata metni sebebi soylemez.\n');
  process.exit(1);
}
