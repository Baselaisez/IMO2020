// Apple Developer takım kimliği.
//
// GERÇEK SÜRTÜNME. project.pbxproj içinde DEVELOPMENT_TEAM anahtarı HİÇ YOKTU.
// Ücretli hesapta imzalama "Automatic" olunca Xcode takımı kendiliğinden
// seçemez ve "Signing for \"App\" requires a development team" diyerek durur.
//
// Takım Xcode'da elle seçilince Xcode bunu project.pbxproj'a yazar — ve o
// dosya kopyada kalıcı olarak "değişmiş" görünür. Kasım ayında Salih'in
// `git pull`'unu tıkayan ikinci dosya tam olarak buydu. Takımı depoya yazmak
// iki sorunu birden bitiriyor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gecerliTeamId, pbxTeamYaz, pbxTeamOku } from '../scripts/ios-team.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('gecerliTeamId: tam 10 karakter, büyük harf ve rakam', () => {
  assert.equal(gecerliTeamId('ABCDE12345'), true);
  assert.equal(gecerliTeamId('A1B2C3D4E5'), true);
  assert.equal(gecerliTeamId('abcde12345'), false, 'küçük harf geçersiz');
  assert.equal(gecerliTeamId('ABCDE1234'), false, '9 karakter');
  assert.equal(gecerliTeamId('ABCDE123456'), false, '11 karakter');
  assert.equal(gecerliTeamId(''), false);
  assert.equal(gecerliTeamId(null), false);
  assert.equal(gecerliTeamId('ABCDE-1234'), false, 'tire geçersiz');
});

// Projedeki gerçek yapıya benzeyen iki yapılandırma (Debug + Release).
const PBX = `
		16A = {
			buildSettings = {
				CODE_SIGN_STYLE = Automatic;
				INFOPLIST_FILE = App/Info.plist;
				PRODUCT_BUNDLE_IDENTIFIER = com.hastakayit.app;
				PRODUCT_NAME = "$(TARGET_NAME)";
			};
		};
		16B = {
			buildSettings = {
				CODE_SIGN_STYLE = Automatic;
				INFOPLIST_FILE = App/Info.plist;
				PRODUCT_BUNDLE_IDENTIFIER = com.hastakayit.app;
				PRODUCT_NAME = "$(TARGET_NAME)";
			};
		};
		16C = {
			buildSettings = {
				PRODUCT_BUNDLE_IDENTIFIER = com.baska.hedef;
			};
		};
`;

test('takım YOKKEN eklenir — her yapılandırmaya', () => {
  // Bu projede anahtar hiç yoktu; yalnızca "varsa değiştir" yazmak hiçbir işe
  // yaramazdı. Ayrıca tek yapılandırmaya yazmak, Xcode'un hangisiyle
  // derlediğine bağlı sessiz bir tutarsızlık bırakırdı.
  const sonuc = pbxTeamYaz(PBX, 'ABCDE12345');
  assert.equal((sonuc.match(/DEVELOPMENT_TEAM = ABCDE12345;/g) || []).length, 2);
  assert.deepEqual(pbxTeamOku(sonuc), ['ABCDE12345']);
});

test('BAŞKA hedefin ayarlarına dokunulmaz', () => {
  // pbxproj'ta proje geneli ve başka hedefler için de buildSettings blokları
  // var; hepsine takım yazmak gereksiz ve kafa karıştırıcı olurdu.
  const sonuc = pbxTeamYaz(PBX, 'ABCDE12345');
  const baska = sonuc.slice(sonuc.indexOf('16C'));
  assert.doesNotMatch(baska, /DEVELOPMENT_TEAM/, 'com.baska.hedef bloğuna yazılmamalı');
});

test('takım VARKEN değiştirilir, ÇİFTLENMEZ', () => {
  // Xcode elle seçimde anahtarı kendisi ekler. Üstüne bir tane daha eklemek
  // aynı blokta iki DEVELOPMENT_TEAM satırı bırakır ve Xcode'u şaşırtır.
  const once = pbxTeamYaz(PBX, 'AAAAA11111');
  const sonra = pbxTeamYaz(once, 'BBBBB22222');
  assert.deepEqual(pbxTeamOku(sonra), ['BBBBB22222']);
  assert.equal((sonra.match(/DEVELOPMENT_TEAM/g) || []).length, 2, 'yapılandırma başına TEK satır');
});

test('iki kez yazmak dosyayı değiştirmez (idempotent)', () => {
  const bir = pbxTeamYaz(PBX, 'ABCDE12345');
  assert.equal(pbxTeamYaz(bir, 'ABCDE12345'), bir);
});

test('geçersiz kimlikle YAZMAZ, hata verir', () => {
  // Bozuk bir değer yazılsaydı Xcode anlaşılmaz bir imzalama hatası verirdi.
  assert.throws(() => pbxTeamYaz(PBX, 'bozuk'), /10 karakter/);
  assert.throws(() => pbxTeamYaz(PBX, ''), /10 karakter/);
});

test('girinti korunur (pbxproj sekme ile yazılır)', () => {
  const sonuc = pbxTeamYaz(PBX, 'ABCDE12345');
  assert.match(sonuc, /\n\t\t\t\tDEVELOPMENT_TEAM = ABCDE12345;/);
});

test('package.json: ios:team komutu tanımlı', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['ios:team'], 'node scripts/ios-team.mjs');
});

test('entitlements iCloud için kurulu (ücretli hesap gerektirir)', () => {
  // Ücretsiz Personal Team iCloud yetkisi vermez; ücretli hesaba geçildiğine
  // göre bu üç anahtarın yerinde olduğunu kilitliyoruz. Biri düşerse
  // FileManager.url(forUbiquityContainerIdentifier:) nil döner ve eşitleme
  // "iCloud kullanılamıyor" diyerek SESSİZCE durur.
  const ent = readFileSync(join(ROOT, 'ios/App/App/App.entitlements'), 'utf8');
  for (const k of ['icloud-container-identifiers', 'icloud-services', 'ubiquity-container-identifiers']) {
    assert.match(ent, new RegExp(`com\\.apple\\.developer\\.${k}`), `${k} eksik`);
  }
  assert.match(ent, /iCloud\.com\.hastakayit\.app/);
  assert.match(ent, /CloudDocuments/);
});

test('iç içe sözlük içeren blokta erken kapanmaz', () => {
  // buildSettings içinde iç içe bir sözlük varsa, bloğun sonunu ilk "};"
  // satırında sanmak bundle kimliğini bloğun DIŞINDA bırakır ve takım hiç
  // yazılmaz — sessizce. Derinlik sayımı bunu önlüyor.
  const icice = `
		9Z = {
			buildSettings = {
				ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
				SOME_NESTED = {
					A = 1;
				};
				PRODUCT_BUNDLE_IDENTIFIER = com.hastakayit.app;
			};
		};
`;
  const sonuc = pbxTeamYaz(icice, 'ABCDE12345');
  assert.deepEqual(pbxTeamOku(sonuc), ['ABCDE12345']);
  assert.equal((sonuc.match(/DEVELOPMENT_TEAM/g) || []).length, 1);
});

test('gerçek project.pbxproj üzerinde de çalışır ve idempotenttir', () => {
  // Uydurma örnek geçip gerçek dosya geçmeseydi test bir işe yaramazdı.
  const gercek = readFileSync(join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
  const bir = pbxTeamYaz(gercek, 'ABCDE12345');
  assert.deepEqual(pbxTeamOku(bir), ['ABCDE12345']);
  // Projede uygulamanın iki yapılandırması var (Debug + Release).
  assert.equal((bir.match(/DEVELOPMENT_TEAM = ABCDE12345;/g) || []).length, 2);
  assert.equal(pbxTeamYaz(bir, 'ABCDE12345'), bir, 'ikinci yazma dosyayı değiştirmemeli');
});

test('DEPODAKİ project.pbxproj takım kimliğini TAŞIYOR', () => {
  // Asıl nöbetçi. Bu değer depoda olmazsa Xcode her temiz kopyada
  // "Signing for \"App\" requires a development team" der ve HİÇBİR ŞEY
  // derlenmez; ayrıca Xcode onu yerel dosyaya yazıp git pull'u tıkatır.
  //
  // Değer burada AÇIKÇA yazılı: başka bir takıma sessizce kayması, imzanın
  // ve iCloud kabının başka bir hesaba bağlanması demektir. Takım gerçekten
  // değişirse bu test kırılır — ki kırılmalı. O zaman:
  //     npm run ios:team <YENI-KIMLIK>
  const pbx = readFileSync(join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
  const takimlar = pbxTeamOku(pbx);
  assert.deepEqual(takimlar, ['J86TKGGQMG'],
    `Takım kimliği beklenenden farklı: ${takimlar.join(', ') || '(hiç yok)'}`);
  // Uygulamanın iki yapılandırması (Debug + Release) da taşımalı: yalnızca
  // birinde olması, Xcode'un hangisiyle derlediğine bağlı sessiz bir
  // tutarsızlık bırakırdı.
  assert.equal((pbx.match(/DEVELOPMENT_TEAM = J86TKGGQMG;/g) || []).length, 2);
});
