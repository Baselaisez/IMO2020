// iPhone uygulamasının sürüm numarası.
//
// GERÇEK HATA. project.pbxproj içinde MARKETING_VERSION elle "5.9.1" yazılıydı
// ve dokuz sürüm boyunca kimse güncellemedi; CURRENT_PROJECT_VERSION hep 1'di.
// 5.18.0 kaynağından derlenen uygulama telefonda kendini 5.9.1 diye tanıtıyordu.
//
// Sessiz hatanın ders kitabı örneği: hiçbir şey kırılmıyor, derleme başarılı,
// uygulama çalışıyor — yalnızca "telefonda hangi sürüm var?" sorusunun cevabı
// yanlış. Mac tarafında tam olarak bu soru yüzünden günlerce uğraştık; orada
// hiç olmazsa derleme çıktısında bir sürüm satırı vardı, telefonda o da yok.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { surumKodu, pbxSurumYaz, pbxSurumOku } from '../scripts/ios-version.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PBX = join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj');
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

test('surumKodu: Android ile AYNI formül', () => {
  // İki platformun numaraları birbirini tutmalı; ayrışırlarsa "hangi sürüm?"
  // sorusu platforma göre farklı cevap verir ve teşhis imkânsızlaşır.
  const androidFormulu = (v) => { const p = v.split('.').map(Number); return p[0] * 10000 + p[1] * 100 + p[2]; };
  for (const v of ['5.9.1', '5.10.0', '5.17.0', '5.18.0', '6.0.0']) {
    assert.equal(surumKodu(v), androidFormulu(v), v);
  }
  assert.equal(surumKodu('5.18.0'), 51800);
});

test('surumKodu: artan olmayı sürdürür, bozuk girdide DURUR', () => {
  assert.ok(surumKodu('5.18.0') > surumKodu('5.17.0'));
  assert.ok(surumKodu('5.18.1') > surumKodu('5.18.0'));
  assert.ok(surumKodu('6.0.0') > surumKodu('5.99.99'));
  // 100'ü aşan ara sürüm formülü artan olmaktan çıkarır (5.100.0 == 6.0.0).
  assert.throws(() => surumKodu('5.100.0'), /99/);
  assert.throws(() => surumKodu('5.18'), /x\.y\.z/);
  assert.throws(() => surumKodu('abc'), /x\.y\.z/);
});

test('pbxSurumYaz: HER yapılandırmadaki değeri değiştirir', () => {
  // Dosyada Debug ve Release için ayrı atamalar var. Yalnızca birini
  // değiştirmek, Xcode'un hangi yapılandırmayla derlediğine bağlı SESSİZ bir
  // tutarsızlık yaratırdı: bir derleme 5.18.0, diğeri 5.9.1 der.
  const ornek = [
    'A = { MARKETING_VERSION = 5.9.1; CURRENT_PROJECT_VERSION = 1; };',
    'B = { MARKETING_VERSION = 5.9.1; CURRENT_PROJECT_VERSION = 1; };',
  ].join('\n');
  const sonuc = pbxSurumYaz(ornek, '5.18.0', 51800);
  assert.equal((sonuc.match(/MARKETING_VERSION = 5\.18\.0;/g) || []).length, 2);
  assert.equal((sonuc.match(/CURRENT_PROJECT_VERSION = 51800;/g) || []).length, 2);
  assert.doesNotMatch(sonuc, /5\.9\.1/);
  assert.doesNotMatch(sonuc, /CURRENT_PROJECT_VERSION = 1;/);
});

test('project.pbxproj GERÇEKTEN package.json ile aynı sürümde', () => {
  // Asıl nöbetçi. Biri sürümü yükseltip `npm run sync` çalıştırmazsa ya da
  // sync'ten bu adım düşerse, bu test kırılır.
  const okunan = pbxSurumOku(readFileSync(PBX, 'utf8'));
  assert.deepEqual(okunan.marketing, [PKG.version],
    `pbxproj ${okunan.marketing.join('/')} diyor, package.json ${PKG.version}. "npm run sync" çalıştırın.`);
  assert.deepEqual(okunan.build, [String(surumKodu(PKG.version))]);
});

test('npm run sync, Xcode öncesi sürümü yazar', () => {
  // Betik var olup çağrılmazsa hiçbir işe yaramaz. `npm run ios` da sync'i
  // çağırdığı için tek kanca burayı korumaya yetiyor.
  assert.match(PKG.scripts.sync, /node scripts\/ios-version\.mjs/,
    'sync, pbxproj sürümünü yazmalı');
  assert.match(PKG.scripts.sync, /ios-version\.mjs && cap sync ios/,
    'sürüm yazma cap sync\'ten ÖNCE olmalı');
  assert.match(PKG.scripts.ios, /npm run sync/, 'npm run ios sync\'i çağırmalı');
});

test('Info.plist sürümü Xcode değişkeninden alır (elle yazılmaz)', () => {
  // Info.plist'e düz "5.9.1" yazılsaydı betik onu göremez, pbxproj'u
  // düzeltmek hiçbir şeyi değiştirmezdi.
  const plist = readFileSync(join(ROOT, 'ios/App/App/Info.plist'), 'utf8');
  assert.match(plist, /<key>CFBundleShortVersionString<\/key>\s*<string>\$\(MARKETING_VERSION\)<\/string>/);
  assert.match(plist, /<key>CFBundleVersion<\/key>\s*<string>\$\(CURRENT_PROJECT_VERSION\)<\/string>/);
});
