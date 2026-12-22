#!/usr/bin/env node
// guncelle.mjs — "npm run guncelle": tek komutla güvenli güncelleme.
//
// NEDEN VAR (gerçek bir gün)
// Doktorun Mac'i beş sürüm geride kalmıştı ve güncellemek üç saat sürdü.
// Üç ayrı tuzağa arka arkaya düşüldü, üçü de SESSİZ:
//
//   1) `git pull` "Your local changes to package-lock.json would be
//      overwritten — Aborting" deyip iptal etti. Terminal akıp gittiği için
//      kimse fark etmedi; `npm run build` eski kodu derledi ve her şey
//      çalışıyormuş gibi göründü. Sürümün hâlâ 5.9.1 olduğu ancak derleme
//      çıktısındaki "hastakayit@5.9.1" yazısından anlaşıldı.
//      (package-lock.json'ı `npm install` her seferinde değiştiriyor; bu
//      dosya ÜRETİLEN bir dosya, yerel değişikliğini atmak güvenli.)
//
//   2) Electron "failed to install correctly" dedi. Sebep `dist` klasörü
//      değil, yanındaki tek satırlık `path.txt` dosyasının eksikliğiydi.
//      Electron'un kendi onarım betiği de "dist zaten var" deyip hiçbir şey
//      yapmadan çıkıyordu.
//
//   3) Electron'un indirici betiği hiç indirmeden çıktı. Bu yüzden burada
//      yedek plan var: gerekirse dosya DOĞRUDAN GitHub'dan indirilir.
//
// Bu betiğin tek işi: bu üç tuzağı önceden kontrol etmek ve HER ADIMI
// EKRANA YAZMAK. Sessiz başarısızlık yok — bir adım tutmazsa durur ve
// nedenini söyler.
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { electronAltYol, electronSaglam, electronZipAdi } from './guncelle-core.mjs';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');

const yaz = (s) => process.stdout.write(s + '\n');
const calistir = (komut, args, opts = {}) =>
  execFileSync(komut, args, { cwd: KOK, encoding: 'utf8', stdio: 'pipe', ...opts });

function adim(no, baslik) { yaz(`\n=== ${no}) ${baslik} ===`); }

// --- 1) Güncellemenin önündeki engelleri kaldır ----------------------------
//
// Bu İKİ dosya da ARAÇLAR tarafından üretilir, elle yazılmaz; ikisi de
// doktorun Mac'inde `git pull`'u "local changes would be overwritten"
// diyerek iptal etti ve güncelleme günlerce inmedi:
//
//   package-lock.json                     -> her `npm install` değiştirir
//   ios/App/App.xcodeproj/project.pbxproj -> Xcode, imzalama takımı seçilince
//                                            ve her derlemede yazar
//
// Doğru hâlleri depodadır; yerel değişikliği atmak veri kaybı DEĞİLDİR.
export const URETILEN_DOSYALAR = [
  'package-lock.json',
  'ios/App/App.xcodeproj/project.pbxproj',
];

adim(1, 'Guncellemenin onundeki engelleri kaldir');
for (const dosya of URETILEN_DOSYALAR) {
  try {
    const kirli = calistir('git', ['status', '--porcelain', '--', dosya]).trim();
    if (!kirli) { yaz(`${dosya} zaten temiz`); continue; }
    calistir('git', ['checkout', '--', dosya]);
    yaz(`${dosya} eski haline getirildi (uretilen dosya, veri degil)`);
  } catch (e) { yaz('UYARI: ' + (e.stderr || e.message)); }
}

// --- 2) Güncellemeyi indir -------------------------------------------------
adim(2, 'Guncellemeyi indir');
const oncekiSurum = JSON.parse(readFileSync(join(KOK, 'package.json'), 'utf8')).version;
try {
  yaz(calistir('git', ['pull']).trim());
} catch (e) {
  yaz('HATA: git pull basarisiz oldu.');
  yaz(String(e.stdout || '') + String(e.stderr || ''));
  yaz('\nGUNCELLEME INMEDI. Yukaridaki metni gonderin; devam etmek anlamsiz,');
  yaz('cunku ESKI surum derlenir ve her sey calisiyormus gibi gorunur.');
  process.exit(1);
}
const yeniSurum = JSON.parse(readFileSync(join(KOK, 'package.json'), 'utf8')).version;
yaz(`Surum: ${oncekiSurum} -> ${yeniSurum}`);

// --- 3) Electron sağlam mı? ------------------------------------------------
adim(3, 'Electron kontrolu');
const eKok = join(KOK, 'node_modules', 'electron');
if (!existsSync(eKok)) {
  yaz('node_modules/electron yok. Once `npm install` calistirin.');
  process.exit(1);
}
const altYol = electronAltYol(process.platform);
const pathTxtYolu = join(eKok, 'path.txt');
const saglam = electronSaglam({
  pathTxt: existsSync(pathTxtYolu) ? readFileSync(pathTxtYolu, 'utf8') : null,
  altYol,
  ikiliVar: existsSync(join(eKok, 'dist', altYol)),
});

if (saglam) {
  yaz('Electron saglam');
} else {
  yaz('Electron eksik — onariliyor');
  const eSurum = JSON.parse(readFileSync(join(eKok, 'package.json'), 'utf8')).version;
  const ad = electronZipAdi(eSurum, process.platform, process.arch);
  const url = `https://github.com/electron/electron/releases/download/v${eSurum}/${ad}`;
  const zip = join(eKok, '_indirme.zip');
  yaz(`Indiriliyor: ${ad}`);
  try {
    if (process.platform === 'win32') {
      // WINDOWS'TA BU ADIM HIC CALISAMAZDI. `unzip` Windows'ta kurulu
      // gelmez ve `printf` de yoktur; eski kod ikisine birden dayandigi
      // icin onarim Windows'ta HER ZAMAN basarisiz olurdu — ustelik
      // "Electron onarilamadi" diyerek, sebebini soylemeden.
      //
      // Burada disaridan hicbir araca dokunmuyoruz: indirmeyi Node'un kendi
      // fetch'i, acmayi ise zaten bagimlilik olan fflate yapiyor.
      const yanit = await fetch(url);
      if (!yanit.ok) throw new Error(`indirme basarisiz: HTTP ${yanit.status}`);
      const { unzipSync } = await import('fflate');
      const dosyalar = unzipSync(new Uint8Array(await yanit.arrayBuffer()));
      rmSync(join(eKok, 'dist'), { recursive: true, force: true });
      mkdirSync(join(eKok, 'dist'), { recursive: true });
      for (const [icAd, icerik] of Object.entries(dosyalar)) {
        if (icAd.endsWith('/')) continue; // klasor girdisi: icerigi yok
        const hedef = join(eKok, 'dist', icAd);
        mkdirSync(dirname(hedef), { recursive: true });
        writeFileSync(hedef, icerik);
      }
    } else {
      // macOS/Linux yolu DEGISMEDI, bilincli olarak. fflate dosya KIPINI
      // tasimaz; burada unzip yerine onu kullansaydik Electron'un ikilisi
      // calistirilabilir olmaz ve uygulama hic acilmazdi. Windows'ta boyle
      // bir kip olmadigi icin orada fflate guvenli.
      // execFileSync, execSync DEGIL: kabuga hic inilmiyor. Yol icinde bosluk
      // ya da tirnak olsa bile (depo bir kez "... 9sq20o 2/" klasorunde
      // calisti) komut bozulmaz.
      execFileSync('curl', ['-fL', '--progress-bar', '-o', zip, url], { stdio: 'inherit' });
      rmSync(join(eKok, 'dist'), { recursive: true, force: true });
      mkdirSync(join(eKok, 'dist'), { recursive: true });
      execFileSync('unzip', ['-q', zip, '-d', join(eKok, 'dist')], { stdio: 'inherit' });
      rmSync(zip, { force: true });
    }
    // path.txt SATIR SONU OLMADAN yazilir: Electron icerigi dogrudan yol
    // birlestirmede kullaniyor, sondaki \n yolu bozar. Eskiden bunu `printf`
    // yapiyordu; o komut Windows'ta yok, ustelik kabuk tirnaklamasina acikti.
    // writeFileSync iki platformda da aynisini yapar ve kabuga hic inmez.
    writeFileSync(pathTxtYolu, altYol);
    yaz('Electron onarildi');
  } catch (e) {
    yaz('HATA: Electron onarilamadi — ' + (e.message || e));
    process.exit(1);
  }
}

// --- 4) Derle --------------------------------------------------------------
adim(4, 'Derle');
execSync('node build.mjs', { cwd: KOK, stdio: 'inherit' });

yaz('\n==================================================');
yaz(`  HAZIR — surum ${yeniSurum}`);
yaz('  Simdi uygulamayi acmak icin:  npm run mac');
yaz('==================================================');
