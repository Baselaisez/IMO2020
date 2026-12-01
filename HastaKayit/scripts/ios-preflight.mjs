// iPhone derlemesi için ortam denetimi.
//
// NEDEN GEREKLİ
// Xcode ile ilgili hatalar Xcode'un KENDİSİNDE anlaşılmaz görünür: "Command
// CompileSwiftSources failed", "unable to find utility xcodebuild" gibi. Oysa
// sebep neredeyse her zaman şu üç şeyden biridir ve üçü de burada saniyeler
// içinde tespit edilip TAM olarak nasıl düzeltileceği yazılabilir:
//
//   1. `xcode-select` hâlâ Command Line Tools'u gösteriyor (Xcode'u sonradan
//      kuranların çoğunda böyledir) → Xcode'un derleyicisi hiç bulunamaz.
//   2. Xcode lisansı kabul edilmemiş → her komut lisans metni basıp çıkar.
//   3. `npm install` çalıştırılmamış → ios/App/CapApp-SPM/Package.swift
//      eklentilere `../../../node_modules/...` göreli yoluyla bağlanır; klasör
//      yoksa Xcode "Missing package product" der.
//
// Çalıştırma:  npm run ios:check   (npm run ios bunu kendiliğinden çağırır)
import { execFileSync } from 'node:child_process';
import { pbxTeamOku } from './ios-team.mjs';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// fileURLToPath ŞART: `new URL(import.meta.url).pathname` yolu YÜZDE KODLU
// bırakır. Klasör adında boşluk varsa ("... 9sq20o 2/") yol içinde %20 kalır,
// hiçbir dosya bulunamaz ve betik "node_modules eksik" gibi YANLIŞ teşhis koyar.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// --- Saf yardımcılar (test edilebilir) -------------------------------------

/**
 * `xcode-select -p` çıktısını yorumlar.
 * Command Line Tools yolu Xcode'un derleyicisini İÇERMEZ; bu durumda derleme
 * kesin başarısız olur, bu yüzden 'clt' ayrı bir durum olarak dönüyor.
 */
export function classifyDeveloperDir(out) {
  const p = String(out || '').trim();
  if (!p) return 'missing';
  if (p.includes('CommandLineTools')) return 'clt';
  if (p.includes('Xcode')) return 'xcode';
  return 'unknown';
}

/** `xcodebuild -version` ilk satırından sürümü çıkarır: "Xcode 16.2" → 16.2 */
export function parseXcodeVersion(out) {
  const m = /Xcode\s+(\d+)(?:\.(\d+))?/.exec(String(out || ''));
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2] || 0), text: `${m[1]}.${m[2] || 0}` };
}

/** `xcrun simctl list runtimes` çıktısında kullanılabilir bir iOS runtime var mı? */
export function hasIosRuntime(out) {
  return /iOS\s+\d+/.test(String(out || ''));
}

/**
 * `xcodebuild -showsdks` çıktısında iOS SDK'sı var mı? Saf.
 *
 * Xcode 16'dan beri platformlar (iOS dahil) Xcode'un kendisiyle GELMEZ, ayrıca
 * indirilir. Yalnızca Xcode kurulmuşsa iOS uygulaması HİÇ derlenemez; hata
 * "iOS x.y is not installed. Please download and install the platform from
 * Xcode > Settings > Components." biçiminde çıkar ve simülatör eksikliğiyle
 * karıştırılır. Simülatör isteğe bağlıdır; SDK zorunludur.
 */
export function hasIosSdk(out) {
  return /-sdk\s+iphoneos\d/.test(String(out || ''));
}

// --- Denetim ---------------------------------------------------------------
// Gövde yalnızca dosya DOĞRUDAN çalıştırıldığında yürür. Testler saf
// ayrıştırıcıları içe aktarıyor; koruma olmasaydı `import` bile denetimi
// başlatır ve macOS olmayan bir makinede process.exit(1) ile testi düşürürdü.

const ok = m => console.log(`  ✅ ${m}`);
const warn = m => console.log(`  ⚠️  ${m}`);
const bad = m => console.log(`  ❌ ${m}`);

/**
 * iCloud eşitlemesinin iOS tarafı eksiksiz bağlanmış mı? Saf — testi var.
 *
 * Üç parça da olmadan eşitleme SESSİZCE çalışmaz: eklenti köprüye kayıtlı
 * olmazsa `ICloudSync` çağrıları "not implemented" der; entitlements dosyası
 * imzaya girmezse `url(forUbiquityContainerIdentifier:)` nil döner. İkisi de
 * Xcode'da anlaşılmaz görünür, o yüzden burada adıyla söylüyoruz.
 *
 * @returns {string[]} boşsa her şey yerinde
 */
export function icloudWiringIssues({ classList, entitlementsExists, pbxHasEntitlements }) {
  const issues = [];
  if (!Array.isArray(classList) || !classList.includes('ICloudSyncPlugin')) {
    issues.push('iCloud eklentisi köprüye kayıtlı değil (capacitor.config.json ▸ packageClassList). Çözüm: npm install && npx cap sync ios');
  }
  if (!entitlementsExists) {
    issues.push('ios/App/App/App.entitlements bulunamadı — iCloud izinleri imzaya girmez.');
  }
  if (!pbxHasEntitlements) {
    issues.push('Xcode projesi App.entitlements dosyasını kullanmıyor (CODE_SIGN_ENTITLEMENTS ayarı eksik).');
  }
  return issues;
}

/**
 * iCloud bulguları ENGELLEYİCİ mi, yoksa sadece uyarı mı? Saf — testi var.
 *
 * KISIR DÖNGÜ: `capacitor.config.json` ÜRETİLEN bir dosyadır (.gitignore'da) ve
 * onu `cap sync` yazar. `npm run ios` sırası: ios:check → sync → cap open.
 * Taze bir klonda dosya henüz yoktur; bunu engelleyici saymak, dosyayı
 * yaratacak adımın HİÇ çalışmamasına yol açıyor ve kullanıcı sonsuza kadar
 * aynı hatayı görüyordu.
 *
 * @returns {'ok'|'warn'|'block'}
 */
export function icloudSeverity({ classList, entitlementsExists, pbxHasEntitlements }) {
  const issues = icloudWiringIssues({ classList, entitlementsExists, pbxHasEntitlements });
  if (!issues.length) return 'ok';
  // Tek eksik ÜRETİLEN dosyaysa ve imzalama tarafı yerindeyse: birazdan yazılacak.
  if (classList === null && entitlementsExists && pbxHasEntitlements) return 'warn';
  return 'block';
}

/**
 * UIScene yaşam döngüsü eksiksiz mi? Saf — testi var.
 *
 * iOS 27 SDK ile derlenen uygulamalarda ZORUNLU. Eksikse uygulama telefonda
 * açılır açılmaz çöker ("Application failed to launch: UIScene life cycle is
 * required for apps built with this SDK") ve Xcode bunu derleme hatası olarak
 * GÖSTERMEZ — bu yüzden burada denetleniyor.
 *
 * @returns {string[]} boşsa her şey yerinde
 */
export function sceneLifecycleIssues({ infoPlist, appDelegate }) {
  const issues = [];
  if (!/UIApplicationSceneManifest/.test(infoPlist)) {
    issues.push('Info.plist içinde UIApplicationSceneManifest yok — uygulama telefonda açılışta çöker.');
  }
  if (!/UISceneDelegateClassName/.test(infoPlist)) {
    issues.push('Info.plist sahne delegesini bildirmiyor (UISceneDelegateClassName).');
  }
  if (!/class\s+SceneDelegate\s*:\s*UIResponder\s*,\s*UIWindowSceneDelegate/.test(appDelegate)) {
    issues.push('AppDelegate.swift içinde SceneDelegate sınıfı yok.');
  }
  return issues;
}

/**
 * `xcrun xctrace list devices` çıktısından BAĞLI GERÇEK cihazları çıkarır.
 *
 * Çıktı üç bölüme ayrılır: == Devices ==, == Devices Offline ==, == Simulators ==.
 * Yalnızca ilki ilgilendiriyor; simülatörü "telefon bağlı" sanmak, doktoru
 * saatlerce yanlış yerde arattırır. Mac'in kendisi de o bölümde listelenir ama
 * iOS sürümü parantezi YOKTUR — ayırt etme kuralı budur.
 *
 * Satır biçimi:  Salih iPhone (26.1) (00008140-0012...)
 */
export function parseXctraceDevices(out) {
  const satirlar = String(out ?? '').split('\n');
  const cihazlar = [];
  let icerideyiz = false;
  for (const ham of satirlar) {
    const satir = ham.trim();
    if (/^==\s*Devices\s*==$/i.test(satir)) { icerideyiz = true; continue; }
    if (/^==/.test(satir)) { icerideyiz = false; continue; }   // Offline, Simulators, …
    if (!icerideyiz || !satir) continue;
    // Ad (iOS sürümü) (UDID) — sürüm parantezi yoksa bu Mac'in kendisidir.
    const m = satir.match(/^(.+?)\s+\(([0-9][0-9.]*)\)\s+\(([0-9A-Fa-f-]{8,})\)$/);
    if (m) cihazlar.push({ ad: m[1].trim(), ios: m[2], udid: m[3] });
  }
  return cihazlar;
}

/**
 * Bağlı cihaz listesine göre ne söylenmeli? Saf — testi var.
 * 'yok'   : hiç telefon görünmüyor (kablo / kilit / Güven / Geliştirici Modu)
 * 'tek'   : tam bir telefon var
 * 'coklu' : birden fazla — Xcode'da YANLIŞ olanı seçmek çok kolay
 */
export function deviceAdvice(cihazlar) {
  if (!cihazlar || cihazlar.length === 0) return 'yok';
  return cihazlar.length === 1 ? 'tek' : 'coklu';
}

function run(cmd, args) {
  try { return { out: execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
  catch (e) { return { err: e, out: `${e.stdout || ''}${e.stderr || ''}` }; }
}

function main() {
const blockers = [];

console.log('\niPhone derleme ortamı denetimi\n');

// 1) macOS?
if (process.platform !== 'darwin') {
  bad(`Bu bilgisayar ${process.platform} — iOS uygulaması YALNIZCA macOS'ta derlenebilir.`);
  console.log('\n     Mac sürümü bu makinede çalışır:  npm run mac\n');
  process.exit(1);
}
ok('macOS');

// 2) xcode-select hangi klasörü gösteriyor?
const dev = run('xcode-select', ['-p']);
const kind = classifyDeveloperDir(dev.out);
if (kind === 'xcode') {
  ok(`Xcode araçları: ${dev.out.trim()}`);
} else if (kind === 'clt') {
  bad('xcode-select Command Line Tools\'u gösteriyor, Xcode\'u değil.');
  blockers.push('sudo xcode-select -s /Applications/Xcode.app/Contents/Developer');
} else {
  bad('Xcode bulunamadı.');
  blockers.push('App Store\'dan Xcode kurun, sonra: sudo xcode-select -s /Applications/Xcode.app/Contents/Developer');
}

// 3) Lisans kabul edilmiş mi? (xcodebuild lisans kabul edilmeden hiçbir şey yapmaz)
if (kind === 'xcode') {
  const ver = run('xcodebuild', ['-version']);
  if (/license/i.test(ver.out) && /agree|accept/i.test(ver.out)) {
    bad('Xcode lisansı kabul edilmemiş.');
    blockers.push('sudo xcodebuild -license accept');
  } else {
    const v = parseXcodeVersion(ver.out);
    if (!v) warn('Xcode sürümü okunamadı.');
    else if (v.major < 15) {
      bad(`Xcode ${v.text} çok eski.`);
      // Package.swift `swift-tools-version: 5.9` ilan ediyor → Xcode 15 tabanı.
      blockers.push('Xcode 15 veya üstüne güncelleyin (App Store ▸ Xcode ▸ Güncelle).');
    } else ok(`Xcode ${v.text}`);
  }
}

// 4) iOS PLATFORMU (SDK) kurulu mu? — ZORUNLU
// Xcode 16'dan beri iOS platformu ayrı indiriliyor; yoksa ne cihaza ne
// simülatöre derleme yapılabilir. En sık atlanan adım budur.
if (kind === 'xcode') {
  const sdks = run('xcodebuild', ['-showsdks']);
  if (hasIosSdk(sdks.out)) ok('iOS platformu (SDK) kurulu');
  else {
    bad('iOS platformu Xcode\'a indirilmemiş — iPhone uygulaması derlenemez.');
    blockers.push('Xcode\'u açın ▸ menüden Xcode ▸ Settings… (⌘,) ▸ Components sekmesi\n        ▸ listedeki "iOS" satırının yanındaki GET / indirme düğmesine basın.\n        Yaklaşık 7-10 GB, internet hızınıza göre 15-60 dakika sürer.');
  }
}

// 5) Simülatör çalışma zamanı (zorunlu DEĞİL — gerçek cihaza kuracaksanız gerekmez)
const rt = run('xcrun', ['simctl', 'list', 'runtimes']);
if (hasIosRuntime(rt.out)) ok('iOS simülatörü kurulu');
else warn('iOS simülatörü kurulu değil — gerçek iPhone\'a kuracaksanız GEREKMEZ.');

// 5b) BAĞLI TELEFON — yeni bir cihaz ilk kez takıldığında en çok burada takılıyor.
// Xcode "cihazı görmüyorsa" sebep neredeyse her zaman şu dörtten biridir ve
// hiçbiri Xcode'da anlaşılır bir hata vermez: kablo veri taşımıyor, telefon
// kilitli, "Bu Bilgisayara Güven" sorulmamış/reddedilmiş, Geliştirici Modu
// kapalı. Burada en azından "görüyor muyuz" sorusunu kesin yanıtlıyoruz.
if (kind === 'xcode') {
  const dl = run('xcrun', ['xctrace', 'list', 'devices']);
  const cihazlar = parseXctraceDevices(dl.out);
  const verdict = deviceAdvice(cihazlar);
  if (verdict === 'yok') {
    warn('Kabloyla bağlı bir iPhone görünmüyor — simülatöre derlemek için sorun değil,');
    console.log('        gerçek telefona kuracaksanız sırayla kontrol edin:');
    console.log('        1) Kablo VERİ taşıyan bir kablo mu (bazı şarj kabloları taşımaz)');
    console.log('        2) Telefon AÇIK ve KİLİDİ AÇIK mı');
    console.log('        3) Telefonda "Bu Bilgisayara Güven" sorusuna Güven denildi mi');
    console.log('        4) Ayarlar > Gizlilik ve Güvenlik > Geliştirici Modu AÇIK mı (açınca telefon yeniden başlar)');
  } else {
    for (const c of cihazlar) ok(`Bağlı iPhone: ${c.ad} (iOS ${c.ios})`);
    if (verdict === 'coklu') {
      warn('Birden fazla cihaz bağlı — Xcode\'da üstteki listeden DOĞRU telefonu seçin.');
    }
  }
}

// 5c) İMZALAMA TAKIMI — ücretli Apple Developer hesabında zorunlu.
// DEVELOPMENT_TEAM yazılı değilse Xcode "Signing for \"App\" requires a
// development team" der ve HİÇBİR ŞEY derlenmez. Bu değer depoya yazılabilir
// (gizli bir anahtar değildir, her uygulamanın imzasında görünür); yazılmazsa
// Xcode'da elle seçilir ve project.pbxproj her kopyada kirlenerek git pull'u
// tıkar — bu projede tam olarak böyle oldu.
{
  const pbxYol = path.join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
  if (existsSync(pbxYol)) {
    const takimlar = pbxTeamOku(readFileSync(pbxYol, 'utf8')).filter(Boolean);
    if (takimlar.length === 1) ok(`İmzalama takımı yazılı: ${takimlar[0]}`);
    else if (takimlar.length > 1) {
      warn(`Yapılandırmalar FARKLI takım kullanıyor: ${takimlar.join(', ')}`);
      console.log('        Tek değere getirin:  npm run ios:team <TAKIM-KIMLIGI>');
    } else {
      warn('İmzalama takımı yazılı değil — Xcode "requires a development team" diyecek.');
      console.log('        Kimliği developer.apple.com > Account > Membership sayfasındaki');
      console.log('        "Team ID" satırında bulursunuz (10 karakter), sonra bir kez:');
      console.log('        npm run ios:team ABCDE12345');
    }
  }
}

// 6) Proje hazır mı?
if (existsSync(path.join(root, 'node_modules', '@capacitor', 'ios'))) ok('npm bağımlılıkları kurulu');
else {
  bad('node_modules eksik — Xcode eklentileri göreli yolla buradan bulur.');
  blockers.push('npm install');
}

if (existsSync(path.join(root, 'ios', 'App', 'App.xcodeproj'))) ok('Xcode projesi yerinde (ios/App)');
else {
  bad('ios/App/App.xcodeproj bulunamadı.');
  blockers.push('npx cap add ios');
}

// 8) iCloud eşitlemesi (iPhone ↔ Mac) bağlı mı?
{
  const cfgPath = path.join(root, 'ios', 'App', 'App', 'capacitor.config.json');
  let classList = null;
  try { classList = JSON.parse(readFileSync(cfgPath, 'utf8')).packageClassList; } catch { /* yok/bozuk */ }
  let pbx = '';
  try { pbx = readFileSync(path.join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'), 'utf8'); } catch { /* yok */ }
  const entitlementsExists = existsSync(path.join(root, 'ios', 'App', 'App', 'App.entitlements'));
  const pbxHasEntitlements = /CODE_SIGN_ENTITLEMENTS\s*=\s*App\/App\.entitlements/.test(pbx);
  const severity = icloudSeverity({ classList, entitlementsExists, pbxHasEntitlements });
  if (severity === 'ok') {
    ok('iCloud eşitlemesi bağlı (iPhone ↔ Mac)');
  } else if (severity === 'warn') {
    warn('iCloud eklenti listesi henüz üretilmemiş — birazdan çalışacak `cap sync` bunu yazacak.');
  } else {
    for (const i of icloudWiringIssues({ classList, entitlementsExists, pbxHasEntitlements })) {
      bad(i);
      blockers.push('npm install && npx cap sync ios');
    }
  }
}

// 9) UIScene yaşam döngüsü (iOS 27 SDK ile zorunlu)
{
  const read = (p) => { try { return readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
  const issues = sceneLifecycleIssues({
    infoPlist: read('ios/App/App/Info.plist'),
    appDelegate: read('ios/App/App/AppDelegate.swift'),
  });
  if (!issues.length) ok('UIScene yaşam döngüsü tamam (iOS 27 SDK şartı)');
  else for (const i of issues) { bad(i); blockers.push('git pull   (düzeltme depoda hazır)'); }
}

// --- Sonuç -----------------------------------------------------------------
if (blockers.length) {
  console.log('\n  Devam etmeden önce şunları çalıştırın:\n');
  for (const b of blockers) console.log(`      ${b}`);
  console.log('\n  Sonra tekrar:  npm run ios\n');
  process.exit(1);
}

console.log(`
  Her şey hazır. Şimdi Xcode açılacak.

  Xcode'da yapılacak TEK ayar (ilk seferde):
    1. Sol panelde mavi "App" simgesine tıklayın
    2. Üstte "Signing & Capabilities" sekmesi
    3. "Team" listesinden Apple hesabınızı seçin
       (listede yoksa: Xcode ▸ Settings ▸ Accounts ▸ + ▸ Apple ID)
    4. Üst ortadaki cihaz seçiciden iPhone'unuzu ya da bir simülatör seçin
    5. ▶ (Run) düğmesi — ya da ⌘R

  iCloud eşitlemesi (iPhone ↔ Mac) hakkında:
    Team'i seçtiğinizde Xcode, "iCloud.com.hastakayit.app" kabını Apple
    hesabınıza KENDİ kaydeder — ek bir şey yapmanız gerekmez. Ücretli Apple
    Developer Program üyeliği şarttır; ücretsiz (Personal Team) hesapta iCloud
    kullanılamaz ve Signing & Capabilities'te kırmızı hata çıkar.
    Ayrıntılar: docs/ICLOUD-ESITLEME.md
`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
