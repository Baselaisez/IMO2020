// ios-version.mjs — iPhone uygulamasının sürüm numaralarını package.json'dan yazar.
//
// NEDEN VAR (gerçek bir hata)
// ios/App/App.xcodeproj/project.pbxproj içinde MARKETING_VERSION elle "5.9.1"
// yazılıydı ve dokuz sürüm boyunca kimse güncellemedi. Sonuç: 5.18.0
// kaynağından derlenen uygulama telefonda kendini 5.9.1 diye tanıtıyordu.
// CURRENT_PROJECT_VERSION ise hep 1 kaldı.
//
// Bu sessiz bir hata: hiçbir şey kırılmıyor, derleme başarılı, uygulama
// çalışıyor. Yalnızca "telefonda hangi sürüm var?" sorusunun cevabı YANLIŞ.
// Mac tarafında tam olarak bu soru yüzünden günlerce uğraştık: güncelleme
// inmemişti ama her şey çalışıyormuş gibi görünüyordu ve bunu ancak derleme
// çıktısındaki sürüm satırından anladık. Telefonda o satır bile yok.
//
// Derleme numarası Android ile AYNI formülü kullanır (5.18.0 -> 51800), böylece
// iki platformun numaraları birbirini tutar ve ikisi de kesintisiz artar.
//
// Çalıştırma: npm run sync bunu kendiliğinden çağırır (Xcode'u açmadan önce).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath ŞART: proje yolunda boşluk varsa .pathname içinde %20 kalır ve
// dosya sessizce bulunamaz. Bu projede bir kez yaşandı.
const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');
const PBX = join(KOK, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');

/**
 * surumKodu('5.18.0') -> 51800. Android'deki formülün AYNISI.
 * Sürüm yükseldikçe artar; ara sürüm (5.18.1) da artırır.
 */
export function surumKodu(surum) {
  const p = String(surum).split('.').map((n) => parseInt(n, 10));
  if (p.length !== 3 || p.some((n) => !Number.isInteger(n) || n < 0)) {
    throw new Error(`Sürüm "x.y.z" biçiminde olmalı, gelen: ${surum}`);
  }
  if (p[1] > 99 || p[2] > 99) {
    // 100'ü aşarsa formül artan olmaktan çıkar (5.100.0 ile 6.0.0 çakışır).
    throw new Error(`Ara sürüm 99'u aşamaz: ${surum}`);
  }
  return p[0] * 10000 + p[1] * 100 + p[2];
}

/**
 * pbxSurumYaz(metin, marketing, build) -> yeni metin
 * project.pbxproj içindeki TÜM MARKETING_VERSION ve CURRENT_PROJECT_VERSION
 * atamalarını değiştirir — dosyada her yapılandırma (Debug/Release) için ayrı
 * birer tane var ve YALNIZCA BİRİNİ değiştirmek, Xcode'un hangi yapılandırmayla
 * derlediğine bağlı sessiz bir tutarsızlık yaratırdı.
 */
export function pbxSurumYaz(metin, marketing, build) {
  return String(metin)
    .replace(/MARKETING_VERSION = [^;]*;/g, `MARKETING_VERSION = ${marketing};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]*;/g, `CURRENT_PROJECT_VERSION = ${build};`);
}

/** Dosyadaki mevcut değerler (tekilleştirilmiş). Testler ve rapor için. */
export function pbxSurumOku(metin) {
  const al = (ad) => [...new Set([...String(metin).matchAll(new RegExp(`${ad} = ([^;]*);`, 'g'))].map((m) => m[1]))];
  return { marketing: al('MARKETING_VERSION'), build: al('CURRENT_PROJECT_VERSION') };
}

// --- CLI -------------------------------------------------------------------
// import edildiğinde ÇALIŞMAZ: testler saf fonksiyonları yan etkisiz kullanır.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const surum = JSON.parse(readFileSync(join(KOK, 'package.json'), 'utf8')).version;
  const kod = surumKodu(surum);
  let metin;
  try {
    metin = readFileSync(PBX, 'utf8');
  } catch {
    // ios/ klasörü olmayan bir kopyada (örn. yalnız Android derlemesi) sessizce
    // geç: burada durmak, ilgisiz bir derlemeyi engellerdi.
    console.log('ios-version: ios/App/App.xcodeproj bulunamadı, atlanıyor.');
    process.exit(0);
  }
  const once = pbxSurumOku(metin);
  const yeni = pbxSurumYaz(metin, surum, kod);
  if (yeni !== metin) writeFileSync(PBX, yeni);
  console.log(`ios-version: ${once.marketing.join('/') || '-'} (build ${once.build.join('/') || '-'})`
    + ` -> ${surum} (build ${kod})${yeni === metin ? ' [zaten doğruydu]' : ''}`);
}
