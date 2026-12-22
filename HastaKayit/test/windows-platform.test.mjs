// Windows (Dell) sürümünün SESSİZCE bozulabilecek yerleri.
//
// Doktorun iki cihazı var: Samsung telefon ve Windows dizüstü. Uygulamanın
// KODU Windows'u zaten biliyordu (main.cjs platforma göre dallanıyor,
// icloud.cjs Mac dışında temiz biçimde kapanıyor), ama PAKETLEME yoktu:
// `build.win` tanımsızdı ve bütün masaüstü betikleri `mac:*` adını taşıyordu.
// Yani uygulama ancak terminalden başlatılabiliyordu — bir doktora yazılım
// teslim etmenin yolu bu değil.
//
// Burada Windows kurulumunu DERLEYEMİYORUZ (bu ortam Linux ve NSIS için Wine
// gerekiyor), gerçek bir Windows makinede deneyemiyoruz da. Bu yüzden statik
// olarak doğrulanabilen her şey doğrulanıyor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

// ---------------------------------------------------------------------------
// Paketleme
// ---------------------------------------------------------------------------

test('Windows hedefi tanımlı ve NSIS kurulumu üretiyor', () => {
  // build.win hiç yoksa `electron-builder --win` varsayılanlara düşer: simge
  // Electron'un genel simgesi olur ve kurulum dosyasının adı projeyle
  // ilgisiz çıkar. Derleme BAŞARILI görünür, çıktı yanlıştır.
  assert.ok(pkg.build?.win, 'build.win tanımlı olmalı');
  assert.deepEqual(pkg.build.win.target, ['nsis'], 'Windows çıktısı NSIS kurulumu olmalı');
  assert.match(pkg.build.win.artifactName, /\$\{version\}/,
    'kurulum dosyasının adında sürüm olmalı, yoksa iki sürüm birbirini ezer');
});

test('Windows simgesi gerçekten VAR olan bir dosyayı gösteriyor', () => {
  // Yol yanlış olsaydı electron-builder sessizce Electron'un kendi simgesini
  // kullanırdı: kurulum çalışır, görev çubuğunda Electron logosu görünür.
  const icon = pkg.build.win.icon;
  assert.equal(icon, 'resources/icon.ico');
  assert.ok(existsSync(join(ROOT, icon)), `${icon} üretilmemiş (npm run icons)`);
});

test('Windows kurulumu YÖNETİCİ HAKKI istemiyor', () => {
  // perMachine true olsaydı kurulum "Program Files"a yazmaya çalışır ve
  // Windows yönetici parolası sorardı. Muayenehanedeki dizüstünde doktorun
  // yönetici hakkı olmayabilir; o noktada kurulum hiç ilerlemez.
  assert.equal(pkg.build.nsis?.perMachine, false,
    'kurulum kullanıcı klasörüne yapılmalı (yönetici hakkı gerekmesin)');
  assert.equal(pkg.build.nsis.createDesktopShortcut, true,
    'doktor uygulamayı masaüstünden açacak');
  assert.equal(pkg.build.nsis.createStartMenuShortcut, true);
});

test('Windows derlemesi Mac çıktısının ÜZERİNE yazmıyor', () => {
  // İki hedef de dist-mac'e yazsaydı, bir Windows derlemesi oradaki .dmg'yi
  // sessizce ezerdi ve elde "hangi dosya hangi platform" belirsizliği kalırdı.
  assert.match(pkg.scripts['win:dist'], /directories\.output=dist-win/,
    'Windows çıktısı ayrı klasöre gitmeli');
  assert.equal(pkg.build.directories.output, 'dist-mac', 'Mac çıktısı değişmemeli');
});

test('Windows derleme çıktısı depoya GİRMEZ', () => {
  // dist-win/ 300 MB'ın üzerinde: açılmış Electron (210 MB'lık .exe), 94 MB'lık
  // NSIS yükü ve kurulum dosyası. .gitignore'a girmeseydi ilk `git add -A`
  // bunların hepsini depoya sokardı — geri alması da kolay olmazdı.
  const ig = readFileSync(join(ROOT, '.gitignore'), 'utf8').split('\n');
  assert.ok(ig.includes('dist-win/'), '.gitignore dist-win/ içermeli');
  assert.ok(ig.includes('dist-mac/'), '.gitignore dist-mac/ içermeli');
});

// ---------------------------------------------------------------------------
// Betikler
// ---------------------------------------------------------------------------

test('masaüstü uygulamasını başlatan komut platformdan bağımsız', () => {
  // Uygulamayı başlatan komutun adı "mac" idi ve Windows'ta da aynı komut
  // çalışıyordu — yani ad yanlış bilgi veriyordu. Artık ortak bir `start` var.
  assert.equal(pkg.scripts.start, 'npm run build && electron electron/main.cjs');
  assert.equal(pkg.scripts.win, 'npm run start');
  // `mac` SİLİNMEDİ: docs/MAC.md ve mac-guncelle-kisayol betiği onu çağırıyor.
  assert.equal(pkg.scripts.mac, 'npm run start', 'eski `npm run mac` çalışmaya devam etmeli');
  assert.ok(pkg.scripts['win:dist'], 'Windows kurulumu üreten komut olmalı');
  assert.ok(pkg.scripts['mac:dist'], 'Mac komutu durmalı');
});

// ---------------------------------------------------------------------------
// Simge dosyasının kendisi
// ---------------------------------------------------------------------------

test('icon.ico geçerli bir ICO ve her girdisi dosyanın içinde', () => {
  // ICO kabını elle yazıyoruz (bkz. resources/make-icons.mjs). Bozuk bir kap
  // derlemeyi kırmayabilir; Windows simgeyi çizemez ve boş kare gösterir.
  const b = readFileSync(join(ROOT, 'resources/icon.ico'));
  assert.equal(b.readUInt16LE(0), 0, 'ayrılmış alan 0 olmalı');
  assert.equal(b.readUInt16LE(2), 1, 'tür 1 (simge) olmalı');
  const n = b.readUInt16LE(4);
  assert.ok(n >= 5, `en az 5 boyut olmalı, bulunan: ${n}`);
  const boyutlar = [];
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 16;
    const w = b.readUInt8(o);
    const len = b.readUInt32LE(o + 8);
    const off = b.readUInt32LE(o + 12);
    assert.ok(off + len <= b.length, `${i}. girdi dosyanın dışını gösteriyor`);
    // Vista'dan beri ICO içinde PNG geçerli; imzayı doğruluyoruz ki boş ya da
    // yarım yazılmış bir girdi fark edilsin.
    assert.equal(b.subarray(off, off + 4).toString('hex'), '89504e47',
      `${i}. girdi PNG değil`);
    boyutlar.push(w === 0 ? 256 : w);
  }
  // Görev çubuğu ve Explorer bu boyutları ister; eksik olanı Windows en
  // yakınından ÖLÇEKLER ve simge bulanık çıkar.
  for (const gereken of [16, 32, 48, 256]) {
    assert.ok(boyutlar.includes(gereken), `${gereken}px girdisi eksik (${boyutlar})`);
  }
});

test('ICO dizininde 256 piksel SIFIR olarak yazılıyor', () => {
  // Genişlik ve yükseklik birer BAYT. 256 bir bayta sığmaz ve ICO biçiminde
  // 0, "256" demektir. 256'yı olduğu gibi yazmaya kalkmak sessizce 0x00
  // taşmasına yol açardı — aynı sonucu verirdi ama yanlış sebeple; bu testin
  // asıl işi, 256'lık girdinin GERÇEKTEN 256x256 PNG olduğunu doğrulamak.
  const b = readFileSync(join(ROOT, 'resources/icon.ico'));
  const n = b.readUInt16LE(4);
  let bulundu = false;
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 16;
    if (b.readUInt8(o) !== 0) continue;
    const off = b.readUInt32LE(o + 12);
    // PNG başlığı: 8 bayt imza + 4 uzunluk + 'IHDR' + genişlik + yükseklik
    assert.equal(b.readUInt32BE(off + 16), 256, '0 yazan girdi 256x256 olmalı');
    assert.equal(b.readUInt32BE(off + 20), 256);
    bulundu = true;
  }
  assert.ok(bulundu, '256 piksellik girdi yok');
});

// ---------------------------------------------------------------------------
// Güncelleyici
// ---------------------------------------------------------------------------

test('guncelle: Windows yolunda KABUK ARACI kullanılmıyor', () => {
  // ESKİ HÂLİ WINDOWS'TA HİÇ ÇALIŞMIYORDU: onarım adımı `unzip` ve `printf`
  // komutlarına dayanıyordu, ikisi de Windows'ta kurulu gelmez. Sonuç,
  // sebebini söylemeyen bir "Electron onarilamadi" hatasıydı.
  const src = readFileSync(join(ROOT, 'scripts/guncelle.mjs'), 'utf8');
  const i = src.indexOf("if (process.platform === 'win32')");
  assert.ok(i > 0, 'Windows dalı bulunamadı');
  const son = src.indexOf('} else {', i);
  assert.ok(son > i, 'Windows dalının sonu bulunamadı');
  // Yorumlar ÇIKARILIYOR: o dalın açıklaması zaten "Windows'ta unzip ve
  // printf yok" diye yazıyor. Yorum metnine bakan bir test, kodu değil
  // anlatımı sınardı ve ilk yazışta tam olarak böyle kırıldı.
  const win = src.slice(i, son).replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(win, /unzip\b/, 'Windows\'ta unzip ÇAĞRILMAMALI (o komut orada yok)');
  assert.doesNotMatch(win, /printf/, 'Windows\'ta printf ÇAĞRILMAMALI (o komut orada yok)');
  assert.doesNotMatch(win, /execSync|execFileSync/, 'Windows dalı kabuğa inmemeli');
  assert.match(win, /await fetch\(url\)/, 'indirme Node\'un kendi fetch\'i ile');
  assert.match(win, /unzipSync/, 'açma fflate ile (zaten bağımlılık)');
});

test('guncelle: Mac yolu unzip kullanmaya DEVAM ediyor', () => {
  // fflate dosya KİPİNİ taşımaz. Mac'te de fflate kullansaydık Electron'un
  // ikilisi çalıştırılabilir olmaz ve uygulama hiç açılmazdı. Windows'ta
  // böyle bir kip olmadığı için orada fflate güvenli.
  const src = readFileSync(join(ROOT, 'scripts/guncelle.mjs'), 'utf8');
  assert.match(src, /execFileSync\('unzip'/, 'Mac/Linux yolu unzip kullanmalı');
  // Kabuk dizgisi DEĞİL, argüman dizisi: yolda boşluk olsa bile bozulmasın.
  assert.doesNotMatch(src, /execSync\(`unzip/, 'unzip kabuk dizgisiyle çağrılmamalı');
  assert.doesNotMatch(src, /execSync\(`curl/, 'curl kabuk dizgisiyle çağrılmamalı');
});

// ---------------------------------------------------------------------------
// Uygulamanın kendisi
// ---------------------------------------------------------------------------

test('veri klasörü Windows\'ta macOS yolunu VARSAYMIYOR', () => {
  // dataDir() Mac'te ~/Library/Application Support altına yazıyor. Windows'ta
  // da oraya yazmaya kalksaydı klasör oluşmaz, veritabanı açılmaz ve
  // uygulama ilk açılışta ölürdü.
  const src = readFileSync(join(ROOT, 'electron/main.cjs'), 'utf8');
  assert.match(src, /isMac \? path\.join\(app\.getPath\('appData'\), 'HastaKayit'\) : path\.join\(os\.homedir\(\), 'HastaKayit'\)/,
    'dataDir() platforma göre dallanmalı');
});

test('iCloud Windows\'ta temiz biçimde KAPANIYOR', () => {
  // iCloud for Windows klasörü başka yere kurar ve kabın adı da farklıdır.
  // Orada Mac yolunu aramak "klasör yok" hatası yerine SESSİZ bir
  // eşitlememeye yol açardı: uygulama açılır, hiçbir şey eşitlenmez.
  const src = readFileSync(join(ROOT, 'electron/icloud.cjs'), 'utf8');
  assert.match(src, /yalnızca Mac sürümünde kullanılabilir/,
    'Mac dışında açık bir sebep döndürmeli');
});
