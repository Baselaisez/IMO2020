// TestFlight / App Store yüklemesini reddettiren şeyler.
//
// NEDEN NÖBETÇİ GEREKİYOR: bu hataların hepsi DAKİKALAR SONRA, Apple'ın
// sunucusunda ortaya çıkar. Xcode'da Archive dakikalarca sürer, yükleme
// başlar, sonra anlaşılmaz bir metinle reddedilir. Hiçbiri yerelde kendini
// belli etmez — simgede alfa kanalı varken simge ekranda gayet normal görünür.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  pngBilgisi, simgeSorunlari, plistSorunlari, ZORUNLU_ACIKLAMALAR,
} from '../scripts/ios-store-check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Verilen ölçü ve renk tipiyle en küçük geçerli PNG başlığını üretir. */
function sahtePng({ en = 1024, boy = 1024, renkTipi = 2, tRNS = false } = {}) {
  const b = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  b.push(0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52);                      // IHDR uzunluk + ad
  for (const v of [en, boy]) b.push((v >> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255);
  b.push(8, renkTipi, 0, 0, 0);                                     // bit derinliği, renk tipi, …
  if (tRNS) b.push(0, 0, 0, 2, 0x74, 0x52, 0x4e, 0x53, 0, 0);       // tRNS parçası
  return new Uint8Array(b);
}

test('pngBilgisi: ölçü ve renk tipini okur', () => {
  assert.deepEqual(pngBilgisi(sahtePng()), { en: 1024, boy: 1024, renkTipi: 2, alfa: false });
  const a = pngBilgisi(sahtePng({ renkTipi: 6 }));
  assert.equal(a.alfa, true, 'RGB+alfa');
  assert.equal(pngBilgisi(sahtePng({ renkTipi: 4 })).alfa, true, 'gri+alfa');
  // Palet tipinde alfa, tRNS parçasıyla gelir — renk tipine bakmak YETMEZ.
  assert.equal(pngBilgisi(sahtePng({ renkTipi: 3, tRNS: true })).alfa, true, 'palet + tRNS');
  assert.equal(pngBilgisi(new Uint8Array([1, 2, 3])), null, 'PNG değilse null');
  assert.equal(pngBilgisi(null), null);
});

test('simgeSorunlari: ALFA en sık ret sebebi', () => {
  assert.deepEqual(simgeSorunlari(pngBilgisi(sahtePng())), []);
  const alfali = simgeSorunlari(pngBilgisi(sahtePng({ renkTipi: 6 })));
  assert.equal(alfali.length, 1);
  assert.match(alfali[0], /ALFA/);
  const kucuk = simgeSorunlari(pngBilgisi(sahtePng({ en: 512, boy: 512 })));
  assert.match(kucuk[0], /1024x1024/);
  assert.match(simgeSorunlari(null)[0], /okunamadı/);
});

test('plistSorunlari: eksik VE BOŞ açıklamayı yakalar', () => {
  const tam = `<plist><dict>
    <key>ITSAppUsesNonExemptEncryption</key><false/>
    ${ZORUNLU_ACIKLAMALAR.map((k) => `<key>${k}</key><string>Gerekce.</string>`).join('\n')}
  </dict></plist>`;
  assert.deepEqual(plistSorunlari(tam), []);

  // Anahtarın VAR OLMASI yetmez; boş metin de reddedilir ve bu çok kolay
  // gözden kaçar (dosyada anahtar görünür, değeri yoktur).
  const bos = tam.replace('<key>NSCameraUsageDescription</key><string>Gerekce.</string>',
    '<key>NSCameraUsageDescription</key><string>   </string>');
  assert.equal(plistSorunlari(bos).length, 1);
  assert.match(plistSorunlari(bos)[0], /BOŞ/);

  const eksik = tam.replace(/<key>NSFaceIDUsageDescription<\/key><string>Gerekce\.<\/string>/, '');
  assert.match(plistSorunlari(eksik)[0], /NSFaceIDUsageDescription yok/);

  const ihracatsiz = tam.replace('<key>ITSAppUsesNonExemptEncryption</key><false/>', '');
  assert.match(plistSorunlari(ihracatsiz)[0], /ITSAppUsesNonExemptEncryption/);
});

test('zorunlu açıklama listesi TAM — tek tek yazılı', () => {
  // Diğer testler örnek plist'i BU LİSTEDEN üretiyor; dolayısıyla listeden bir
  // madde düşerse onlar da onu aramaz ve hiçbiri kırılmaz. İlk denememde tam
  // olarak bu oldu: takvim iznini listeden sildim, bütün testler geçti.
  // Liste bu yüzden burada AYRICA, elle yazılı.
  assert.deepEqual([...ZORUNLU_ACIKLAMALAR].sort(), [
    'NSCalendarsWriteOnlyAccessUsageDescription',
    'NSCameraUsageDescription',
    'NSFaceIDUsageDescription',
    'NSPhotoLibraryUsageDescription',
  ]);
});

test('ihracat uyumu: anahtarın VAR OLMASI yetmez, true/false olmalı', () => {
  // Anahtar metin değerle yazılırsa Apple onu yok sayar ve soruları yine
  // sorar. Yalnızca anahtar adını aramak bunu kaçırır.
  const taban = ZORUNLU_ACIKLAMALAR.map((k) => `<key>${k}</key><string>Gerekce.</string>`).join('\n');
  const bozuk = `<plist><dict><key>ITSAppUsesNonExemptEncryption</key><string>false</string>${taban}</dict></plist>`;
  const sorunlar = plistSorunlari(bozuk);
  assert.equal(sorunlar.length, 1);
  assert.match(sorunlar[0], /ITSAppUsesNonExemptEncryption/);
  // true da geçerlidir (şifreleme kullanılıyorsa) — sadece false dayatmıyoruz.
  const dogruTrue = `<plist><dict><key>ITSAppUsesNonExemptEncryption</key><true/>${taban}</dict></plist>`;
  assert.deepEqual(plistSorunlari(dogruTrue), []);
});

test('GERÇEK simge ve Info.plist yüklemeye hazır', () => {
  // Asıl nöbetçi. Biri simgeyi saydam bir sürümle değiştirirse ya da bir izin
  // açıklamasını silerse, Archive'dan dakikalar sonra değil BURADA kırılır.
  const simge = readFileSync(join(ROOT, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'));
  assert.deepEqual(simgeSorunlari(pngBilgisi(simge)), []);
  const plist = readFileSync(join(ROOT, 'ios/App/App/Info.plist'), 'utf8');
  assert.deepEqual(plistSorunlari(plist), []);
});

test('package.json: ios:store komutu tanımlı', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['ios:store'], 'node scripts/ios-store-check.mjs');
});
