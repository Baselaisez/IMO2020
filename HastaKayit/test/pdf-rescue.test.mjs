// PDF form okuma: macOS Önizleme'de doldurulmuş formların KAYBOLMASI.
//
// GERÇEK VAKA. Bir danışan formu macOS Önizleme'de doldurup gönderdi.
// Önizleme'de altı alanın altısı da doluydu. Uygulama "PDF formundan veri
// okunmadı; alanların doldurulduğundan emin olun" dedi — yani suçu hastaya
// yükledi. Ölçüm: pypdf aynı dosyadan altısını da okuyor, pdf-lib ise hiçbirini.
//
// Sebep: Önizleme kaydederken DOLU alan nesnelerini düz metin olarak ekliyor,
// ama pdf-lib'in çözdüğü çapraz başvuru tablosu dosyanın ESKİ, BOŞ alanlarını
// gösteriyor. getText() her alan için undefined dönüyor; hata hiçbir yerde
// istisna olarak görünmüyor. Sessiz veri kaybının ders kitabı örneği.
//
// Buradaki örnek dosya SENTETİKTİR: gerçek hastanın adı, telefonu ve şikâyeti
// hiçbir yerde saklanmaz. Taklit edilen şey veri değil, Önizleme'nin YAZIM
// BİÇİMİ: onaltılık UTF-16 alan adı, sekizlik kaçışlı UTF-16 değer, ve aynı
// alanın biri boş biri dolu iki kopyası.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  duzDizgiOku, onaltilikDizgiOku, baytlarıMetne, nesnedenAlan, scanFormValues,
} from '../src/js/pdf-rescue.js';
import { cleanFieldValue } from '../src/js/form-fields.js';
import { parseForm } from '../src/js/pdf-form.js';

const bayt = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0) & 0xff));

// ---------------------------------------------------------------------------
// Dizgi çözücüler
// ---------------------------------------------------------------------------

test('düz dizgi: kaçışlar, sekizlik diziler, iç içe parantez', () => {
  assert.deepEqual(duzDizgiOku('(Ali tok)', 0).bytes, [...'Ali tok'].map((c) => c.charCodeAt(0)));
  // Sekizlik: Önizleme UTF-16 baytlarını böyle yazıyor. \376\377 = BOM.
  assert.deepEqual(duzDizgiOku(String.raw`(\376\377)`, 0).bytes, [0xfe, 0xff]);
  // 1, 2 ve 3 haneli sekizlik hepsi geçerli.
  assert.deepEqual(duzDizgiOku(String.raw`(\0\10\101)`, 0).bytes, [0, 8, 65]);
  // Kaçışlı parantez dizgiyi BİTİRMEZ.
  assert.deepEqual(duzDizgiOku(String.raw`(a\)b)`, 0).bytes, [97, 41, 98]);
  // İç içe parantez sayılır.
  assert.equal(baytlarıMetne(duzDizgiOku('(a(b)c)', 0).bytes), 'a(b)c');
  // Ters bölü + satır sonu: satır devamı, hiçbir şey eklenmez.
  assert.equal(baytlarıMetne(duzDizgiOku('(ab\\\ncd)', 0).bytes), 'abcd');
  assert.equal(duzDizgiOku('(kapanmamis', 0), null, 'kapanmamış dizgi null döner');
});

test('onaltılık dizgi: tek hane 0 ile tamamlanır, << sözlüktür', () => {
  assert.equal(baytlarıMetne(onaltilikDizgiOku('<414243>', 0).bytes), 'ABC');
  assert.deepEqual(onaltilikDizgiOku('<41 42\n43>', 0).bytes, [65, 66, 67], 'boşluklar yok sayılır');
  assert.deepEqual(onaltilikDizgiOku('<4>', 0).bytes, [0x40], 'tek hane 0 ile tamamlanır');
  assert.equal(onaltilikDizgiOku('<< /A 1 >>', 0), null, 'çift < sözlük açılışıdır, dizgi değil');
});

test('BOM varsa UTF-16BE, yoksa Latin-1', () => {
  // "Ayşe" — ş = U+015F. Tam da Önizleme'nin yazdığı biçim.
  assert.equal(baytlarıMetne([0xfe, 0xff, 0, 0x41, 0, 0x79, 1, 0x5f, 0, 0x65]), 'Ayşe');
  assert.equal(baytlarıMetne([0x41, 0x79, 0x65]), 'Aye');
  assert.equal(baytlarıMetne([]), '');
});

// ---------------------------------------------------------------------------
// Nesne tarama
// ---------------------------------------------------------------------------

test('/Type, /T sanılmaz', () => {
  // GERÇEK TUZAK: ilk taramamda `/Type /Pages` düğümü "adı T olan alan" diye
  // eşleşti. Ad belirteci TAM eşleşmeli, önek olarak değil.
  assert.equal(nesnedenAlan('<< /Count 1 /Kids [ 2 0 R ] /Type /Pages >>'), null);
});

test('yalnızca EN DIŞ sözlükteki /T ve /V okunur', () => {
  // Widget nesnelerinin içinde /MK, /BS gibi iç sözlükler var. Oradaki bir /V'yi
  // alan değeri sanmak sessiz bir hata olurdu.
  // SIRA ÖNEMLİ: yanlış değer doğru olanın ARDINDAN geliyor. Önce gelseydi,
  // derinlik koruması kaldırılsa bile doğru değer üstte kalır ve test hatayı
  // kaçırırdı — ilk yazdığımda tam olarak bu oldu.
  const g = '<< /T (phone) /V (5551234567) /MK << /V (YANLIS) /BC [ 0 0 0 ] >> /FT /Tx >>';
  assert.deepEqual(nesnedenAlan(g), { ad: 'phone', deger: '5551234567' });
  // Ayrıca iç sözlükteki /T de alan adı sanılmamalı.
  const g2 = '<< /T (phone) /V (555) /AP << /T (YANLISAD) /N 9 0 R >> >>';
  assert.deepEqual(nesnedenAlan(g2), { ad: 'phone', deger: '555' });
});

test('adı olup değeri olmayan alan: boş değer', () => {
  assert.deepEqual(nesnedenAlan('<< /FT /Tx /Kids [ 9 0 R ] /T <6e616d65> >>'), { ad: 'name', deger: '' });
});

// Önizleme'nin yazım biçimini taklit eden SENTETİK dosya.
// Her alan iki kez geçer: önce ESKİ boş kopya, sonra YENİ dolu kopya — gerçek
// dosyadaki durumun aynısı. Doğru davranış: dolu olan kazanır.
// Bir JS dizgisini Önizleme'nin yazdığı biçime çevirir: BOM + UTF-16BE, her
// bayt üç haneli sekizlik. Üç hane HER ZAMAN kullanılır — iki hane yazıp
// ardından rakam gelirse kaçış sınırı belirsizleşir.
// (Bu yardımcı, ilk yazdığımda elle kaçış yazarken yaptığım hatadan doğdu:
//  BOM'u unutunca \377\374 "ÿü" diye okundu ve test bunu yakaladı.)
function utf16Sekizlik(s) {
  const sekiz = (b) => '\\' + b.toString(8).padStart(3, '0');
  let out = sekiz(0xfe) + sekiz(0xff);
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    out += sekiz(c >> 8) + sekiz(c & 0xff);
  }
  return out;
}

function sahteOnizlemePdf() {
  const hexAd = (s) => 'feff' + [...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  const bosAlan = (no, ad) => `${no} 0 obj\n<< /FT /Tx /Kids [ ${no + 1} 0 R ] /T <${hexAd(ad)}> /DA (0 0 0 rg) >>\nendobj\n`;
  const doluAlan = (no, ad, v) => `${no} 0 obj\n<< /V (${v}) /DA (0 0 0 rg) /T <${hexAd(ad)}> /Kids [ ${no + 1} 0 R ] /FT /Tx >>\nendobj\n`;
  return '%PDF-1.7\n'
    + bosAlan(9, 'name') + bosAlan(12, 'mother') + bosAlan(15, 'birthdate')
    + bosAlan(18, 'residence') + bosAlan(21, 'phone') + bosAlan(24, 'diagnosis')
    // Dolu kopyalar: ASCII olanlar düz, Türkçe olanlar sekizlik UTF-16.
    + doluAlan(31, 'name', 'Ayse Yilmaz')
    + doluAlan(33, 'mother', String.raw`\376\377\000F\000a\000t\000m\000a`)
    + doluAlan(35, 'birthdate', '03.04.1975')
    // "Üsküdar" — Ü=U+00DC, ü=U+00FC
    + doluAlan(37, 'residence', String.raw`\376\377\000\334\000s\000k\000\374\000d\000a\000r`)
    + doluAlan(39, 'phone', '5551234567')
    // "Uykusuzluk" + satır sonu + görünmez U+FFFC çöpü (gerçek dosyada vardı)
    + doluAlan(41, 'diagnosis', utf16Sekizlik('Uykusuzluk\n\uFFFC ve kaygi'))
    + '%%EOF\n';
}

test('scanFormValues: DOLU kopya BOŞ kopyayı ezer', () => {
  const m = scanFormValues(bayt(sahteOnizlemePdf()));
  assert.equal(m.get('name'), 'Ayse Yilmaz');
  assert.equal(m.get('mother'), 'Fatma');
  assert.equal(m.get('birthdate'), '03.04.1975');
  assert.equal(m.get('residence'), 'Üsküdar');
  assert.equal(m.get('phone'), '5551234567');
  assert.match(m.get('diagnosis'), /^Uykusuzluk/);
});

test('scanFormValues: SONRA gelen boş kopya, önceki dolu değeri EZMEZ', () => {
  // Sentetik dosyada boş kopyalar dolu olanlardan ÖNCE geliyor; o sırada
  // koruma kaldırılsa bile sonuç doğru çıkıyordu, yani test hatayı kaçırıyordu.
  // Gerçek hayatta sıra garanti değil: bir okuyucu alanı yeniden yazarken boş
  // bir kopyayı sona koyabilir. Asıl kural şu: DOLU olan kazanır.
  const pdf = '%PDF-1.7\n'
    + '7 0 obj\n<< /FT /Tx /T (phone) /V (5551234567) >>\nendobj\n'
    + '8 0 obj\n<< /FT /Tx /T (phone) >>\nendobj\n'
    + '%%EOF\n';
  assert.equal(scanFormValues(bayt(pdf)).get('phone'), '5551234567');
});

test('scanFormValues: bozuk girdide istisna fırlatmaz', () => {
  assert.equal(scanFormValues(new Uint8Array([1, 2, 3])).size, 0);
  assert.equal(scanFormValues(bayt('merhaba dunya')).size, 0);
  assert.equal(scanFormValues(bayt('5 0 obj << /T (a) ')).size, 0, 'endobj yoksa eşleşmez');
});

// ---------------------------------------------------------------------------
// Uçtan uca
// ---------------------------------------------------------------------------

test('parseForm: Önizleme biçimindeki formu OKUR (asıl hata buydu)', async () => {
  const r = await parseForm(bayt(sahteOnizlemePdf()));
  assert.equal(r.name, 'Ayse Yilmaz');
  assert.equal(r.mother_name, 'Fatma');
  assert.equal(r.birth_date, '1975-04-03', 'gg.aa.yyyy -> YYYY-AA-GG');
  assert.equal(r.residence, 'Üsküdar');
  assert.equal(r.phone, '5551234567');
  assert.equal(r.diagnosis, 'Uykusuzluk ve kaygi', 'satır sonu boşluğa, U+FFFC silinir');
});

test('parseForm: PDF olmayan baytlarda boş sonuç, istisna yok', async () => {
  const r = await parseForm(new Uint8Array([0, 1, 2, 3]));
  assert.deepEqual(Object.values(r), ['', '', '', '', '', '']);
});

// ---------------------------------------------------------------------------
// Görünmez çöp
// ---------------------------------------------------------------------------

test('cleanFieldValue: görünmez çöp silinir, Türkçe harfler durur', () => {
  // U+FFFC gerçek formda tanı alanında DÖRT kez vardı: ekranda hiçbir şey
  // göstermiyor ama hasta kartına kaydedilip aramada ve Excel'de taşınıyordu.
  assert.equal(cleanFieldValue('Kaygi￼ bozuklugu'), 'Kaygi bozuklugu');
  assert.equal(cleanFieldValue('a​b‎c'), 'abc', 'sıfır genişlikli ve yön işaretleri');
  assert.equal(cleanFieldValue('x\u0001y'), 'xy', 'denetim karakterleri');
  assert.equal(cleanFieldValue('Şişli  Ğ\tİ\nı'), 'Şişli Ğ İ ı', 'Türkçe harfler korunur');
  assert.equal(cleanFieldValue('  bosluk  '), 'bosluk');
  assert.equal(cleanFieldValue(null), '');
  assert.equal(cleanFieldValue(undefined), '');
});

test('Word yolu da görünmez çöpten temizlenir', async () => {
  // Aynı U+FFFC, iPhone'da doldurulmuş bir .docx'ten de gelebilir. PDF'i
  // temizleyip Word'ü unutmak, hatayı yarı yarıya çözmek olurdu.
  const { generateBlankDocx, parseDocx } = await import('../src/js/docx-form.js');
  const dolu = await generateBlankDocx({ name: 'Ayse\uFFFC Yilmaz', diagnosis: 'Kaygi\u200B' });
  const out = await parseDocx(dolu);
  assert.equal(out.name, 'Ayse Yilmaz');
  assert.equal(out.diagnosis, 'Kaygi');
});
