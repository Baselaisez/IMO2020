// Masaüstündeki çift tıklanabilir güncelleyici.
//
// GERÇEK KISIR DÖNGÜ. Güncellemeyi tek komuta indiren `npm run guncelle`
// 5.16.0 ile geldi. Doktorun Mac'i 5.15.0'daydı, dolayısıyla o komut orada
// YOKTU: terminal "Missing script: guncelle" dedi. Yani güncellemeyi
// kolaylaştıran araç, ancak güncelledikten sonra ortaya çıkıyordu.
//
// Masaüstündeki dosya bu döngüyü kırar ve bir daha Terminal'e komut
// yazılmasını gerektirmez. Bu testler, ÜRETİLEN dosyanın gerçekten böyle
// davrandığını kilitler — betiği gerçekten çalıştırıp çıktısını okuyarak,
// kaynağa bakarak değil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, statSync, rmSync, mkdirSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Betiği sahte bir EV klasörüyle çalıştırır ve üretilen dosyayı döndürür. */
function uret(proje) {
  const ev = mkdtempSync(join(tmpdir(), 'hk-ev-'));
  execFileSync('bash', [join(ROOT, 'scripts/mac-guncelle-kisayol.sh'), ...(proje ? [proje] : [])], {
    env: { ...process.env, HOME: ev }, encoding: 'utf8',
  });
  const yol = join(ev, 'Desktop', 'Hasta Kayit Guncelle.command');
  return { ev, yol, metin: readFileSync(yol, 'utf8'), kip: statSync(yol).mode };
}

/**
 * Sahte bir proje kurar: istenen package.json, ve `git` ile `npm` yerine
 * çağrıldıklarını bir dosyaya yazan taklitler. Böylece üretilen dosyayı
 * GERÇEKTEN çalıştırıp ne yaptığını okuyabiliyoruz.
 */
function sahteProje(scripts) {
  const dizin = mkdtempSync(join(tmpdir(), 'hk-proje-'));
  writeFileSync(join(dizin, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', scripts }));
  const bin = join(dizin, 'bin');
  mkdirSync(bin);
  const gunluk = join(dizin, 'cagrilar.log');
  for (const ad of ['git', 'npm']) {
    const yol = join(bin, ad);
    writeFileSync(yol, `#!/bin/bash\necho "${ad} $@" >> "${gunluk}"\nexit 0\n`);
    chmodSync(yol, 0o755);
  }
  return { dizin, bin, gunluk };
}

function calistir(komutDosyasi, bin, ev) {
  execFileSync('bash', [komutDosyasi], {
    env: { ...process.env, HOME: ev, PATH: `${bin}:${process.env.PATH}` },
    encoding: 'utf8', timeout: 30000,
  });
}

test('masaüstü güncelleyicisi üretilir ve ÇALIŞTIRILABİLİR', () => {
  // Çalıştırma izni yoksa çift tıklama Terminal'i açar ve hiçbir şey yapmaz —
  // kullanıcı için "bozuk" demektir, ama hiçbir hata mesajı çıkmaz.
  const { ev, kip } = uret();
  try { assert.equal(kip & 0o111, 0o111, 'üç kullanıcı sınıfı için de +x olmalı'); }
  finally { rmSync(ev, { recursive: true, force: true }); }
});

test('güncelleyici, proje yolunu İÇİNE gömer', () => {
  // Masaüstünden çift tıklandığında çalışma klasörü proje DEĞİLDİR; yol
  // gömülmezse betik yanlış klasörde çalışır ve sessizce başarısız olur.
  const { ev, metin } = uret();
  try {
    assert.match(metin, new RegExp(`cd "${ROOT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`),
      'projenin tam yolu gömülmeli');
    assert.match(metin, /Proje klasoru bulunamadi/, 'klasör taşınmışsa bunu SÖYLEMELİ');
  } finally { rmSync(ev, { recursive: true, force: true }); }
});

test('ESKİ sürümde takılmaz: guncelle komutu YOKSA git pull ÇALIŞTIRIR', () => {
  // Kısır döngünün ta kendisi, ve bu test onu GERÇEKTEN çalıştırarak sınıyor.
  // Önce yalnızca kaynağa bakan bir test yazmıştım; kontrolü `if false &&` ile
  // devre dışı bıraktığımda hatayı KAÇIRDI. Davranışı ancak davranış sınar.
  const proje = sahteProje({ mac: 'echo ac' });     // guncelle YOK (5.15.0 gibi)
  const { ev, yol } = uret(proje.dizin);
  try {
    calistir(yol, proje.bin, ev);
    const log = readFileSync(proje.gunluk, 'utf8');
    assert.match(log, /^git pull$/m, 'eski sürümde elle çekme yapılmalı');
    assert.match(log, /git checkout -- package-lock\.json/, 'pull\'u engelleyen dosya temizlenmeli');
    assert.match(log, /npm run mac/, 'sonunda uygulama açılmalı');
  } finally {
    rmSync(ev, { recursive: true, force: true });
    rmSync(proje.dizin, { recursive: true, force: true });
  }
});

test('YENİ sürümde gereksiz git pull YAPMAZ', () => {
  // guncelle komutu zaten çekmeyi yapıyor; burada bir kez daha çekmek hem
  // gereksiz hem de kafa karıştırıcı iki ayrı hata noktası yaratırdı.
  const proje = sahteProje({ mac: 'echo ac', guncelle: 'echo guncelle' });
  const { ev, yol } = uret(proje.dizin);
  try {
    calistir(yol, proje.bin, ev);
    const log = readFileSync(proje.gunluk, 'utf8');
    assert.doesNotMatch(log, /git pull/, 'yeni sürümde doğrudan git pull çağrılmamalı');
    assert.match(log, /npm run guncelle/, 'güncelleme guncelle komutuyla yapılmalı');
    assert.match(log, /npm run mac/);
  } finally {
    rmSync(ev, { recursive: true, force: true });
    rmSync(proje.dizin, { recursive: true, force: true });
  }
});

test('hata olursa pencere KAPANMAZ', () => {
  // .command dosyası bittiğinde Terminal penceresi kapanabiliyor. Hata mesajı
  // ekranda kalmazsa kullanıcı fotoğrafını gönderemez ve biz kör kalırız —
  // bu projede teşhisin tek kaynağı o fotoğraflar.
  const { ev, metin } = uret();
  try {
    const duraklar = metin.match(/read -n 1 -s -r -p/g) || [];
    assert.ok(duraklar.length >= 3, `her hata dalında duraklama olmalı, bulunan: ${duraklar.length}`);
    assert.match(metin, /Pencereyi kapatmayin/);
  } finally { rmSync(ev, { recursive: true, force: true }); }
});

test('güncelleyici sonunda uygulamayı AÇAR', () => {
  // Tek çift tıklama: güncelle + aç. İkinci bir adım kalırsa kullanıcı yine
  // Terminal'e dönmek zorunda kalır ve kazanım kaybolur.
  const { ev, metin } = uret();
  try { assert.match(metin.trim(), /npm run mac$/m, 'son adım uygulamayı başlatmalı'); }
  finally { rmSync(ev, { recursive: true, force: true }); }
});

test('package.json: kısayol komutu tanımlı', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['mac:guncelle-kisayol'], 'bash scripts/mac-guncelle-kisayol.sh');
});
