// ios-team.mjs — Apple Developer takım kimliğini Xcode projesine yazar.
//
// NEDEN VAR (gerçek bir sürtünme)
// project.pbxproj içinde DEVELOPMENT_TEAM anahtarı HİÇ YOKTU. Ücretli Apple
// Developer hesabıyla imzalama "Automatic" olduğunda Xcode takımı kendiliğinden
// seçemez ve her temiz kopyada şunu der:
//
//     Signing for "App" requires a development team.
//
// Takım Xcode'da elle seçilince Xcode bunu project.pbxproj'a YAZAR. O yüzden
// Salih'in kopyasında bu dosya hep "değişmiş" görünüyordu — ve kasım ayında
// `git pull`'u tıkayan şey de buydu. Takımı depoya yazmak iki sorunu birden
// bitiriyor: her kopya ilk denemede derleniyor ve dosya artık kirlenmiyor.
//
// Takım kimliği GİZLİ BİR ANAHTAR DEĞİLDİR: App Store'daki her uygulamanın
// imzasında görünür. Parola ya da sertifika değildir.
//
// Kullanım:
//   node scripts/ios-team.mjs            # mevcut değeri yazdırır
//   node scripts/ios-team.mjs ABCDE12345 # yazar
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = join(dirname(fileURLToPath(import.meta.url)), '..');
const PBX = join(KOK, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
const BUNDLE = 'com.hastakayit.app';

/** Apple takım kimliği: tam 10 karakter, BÜYÜK harf ve rakam. Saf — testi var. */
export function gecerliTeamId(s) {
  return /^[A-Z0-9]{10}$/.test(String(s ?? ''));
}

/** pbxproj'taki mevcut DEVELOPMENT_TEAM değerleri (tekilleştirilmiş). */
export function pbxTeamOku(metin) {
  return [...new Set([...String(metin).matchAll(/DEVELOPMENT_TEAM = ([^;]*);/g)].map((m) => m[1].trim()))];
}

/**
 * pbxTeamYaz(metin, team) -> yeni metin
 *
 * Takımı, uygulamanın HER yapılandırmasına yazar. Anahtar varsa değiştirir,
 * yoksa EKLER — bu projede hiç yoktu, yani yalnızca "değiştir" yazmak hiçbir
 * işe yaramazdı.
 *
 * Yalnızca PRODUCT_BUNDLE_IDENTIFIER = com.hastakayit.app olan bloklara
 * dokunur: pbxproj'ta proje geneli ve başka hedefler için de buildSettings
 * blokları var, onlara takım yazmak gereksiz ve kafa karıştırıcı olurdu.
 */
export function pbxTeamYaz(metin, team) {
  if (!gecerliTeamId(team)) throw new Error(`Takım kimliği 10 karakter, büyük harf/rakam olmalı: ${team}`);
  const satirlar = String(metin).split('\n');
  const out = [];
  let blok = null;      // içinde bulunduğumuz buildSettings bloğunun satırları
  let derinlik = 0;     // süslü parantez derinliği: iç içe sözlükte erken kapanmayalım
  for (const satir of satirlar) {
    if (blok === null) {
      if (/^\s*buildSettings = \{\s*$/.test(satir)) { blok = [satir]; derinlik = 1; continue; }
      out.push(satir);
      continue;
    }
    blok.push(satir);
    derinlik += (satir.match(/\{/g) || []).length;
    derinlik -= (satir.match(/\}/g) || []).length;
    if (derinlik <= 0) { out.push(...blokIsle(blok, team)); blok = null; }
  }
  if (blok) out.push(...blok);   // kapanmamış blok: dokunma
  return out.join('\n');
}

/**
 * Tek bir buildSettings bloğunu işler.
 *
 * AÇIKÇA IDEMPOTENT: önce varsa eski DEVELOPMENT_TEAM satırları ATILIR, sonra
 * bundle kimliği satırının hemen üstüne TEK bir tane eklenir. İlk yazdığımda
 * "varsa değiştir, yoksa ekle" demiştim; ikinci çalıştırmada satır çiftleniyordu
 * ve bunu idempotentlik testi yakaladı. Aynı blokta iki DEVELOPMENT_TEAM satırı
 * Xcode'u şaşırtır.
 */
function blokIsle(blok, team) {
  const bundleRe = new RegExp(`^(\\s*)PRODUCT_BUNDLE_IDENTIFIER = ${BUNDLE.replace(/\./g, '\\.')};\\s*$`);
  if (!blok.some((l) => bundleRe.test(l))) return blok;   // başka hedef: dokunma
  const temiz = blok.filter((l) => !/^\s*DEVELOPMENT_TEAM = [^;]*;\s*$/.test(l));
  const out = [];
  for (const satir of temiz) {
    const m = satir.match(bundleRe);
    if (m) out.push(`${m[1]}DEVELOPMENT_TEAM = ${team};`);
    out.push(satir);
  }
  return out;
}

// --- CLI -------------------------------------------------------------------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let metin;
  try { metin = readFileSync(PBX, 'utf8'); }
  catch { console.log('ios-team: ios/App/App.xcodeproj bulunamadı.'); process.exit(1); }

  const istenen = process.argv[2];
  if (!istenen) {
    const mevcut = pbxTeamOku(metin).filter(Boolean);
    if (mevcut.length) console.log(`ios-team: mevcut takım kimliği -> ${mevcut.join(', ')}`);
    else {
      console.log('ios-team: takım kimliği YAZILI DEĞİL.');
      console.log('  Xcode, Signing for App requires a development team diyecektir.');
      console.log('  Kimliği developer.apple.com > Account > Membership sayfasında "Team ID"');
      console.log('  satırında bulursunuz (10 karakter). Sonra:');
      console.log('      npm run ios:team ABCDE12345');
    }
    process.exit(0);
  }
  if (!gecerliTeamId(istenen)) {
    console.log(`ios-team: "${istenen}" geçerli bir takım kimliği değil (10 karakter, büyük harf/rakam).`);
    process.exit(1);
  }
  const yeni = pbxTeamYaz(metin, istenen);
  if (yeni !== metin) writeFileSync(PBX, yeni);
  console.log(`ios-team: takım kimliği -> ${istenen}${yeni === metin ? ' [zaten doğruydu]' : ''}`);
  console.log('  Bunu commit edin; böylece her kopyada Xcode takımı kendiliğinden bulur');
  console.log('  ve project.pbxproj bir daha "değişmiş" görünüp git pull\'u tıkamaz.');
}
