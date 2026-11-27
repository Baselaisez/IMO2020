// pdf-rescue.js — PDF form alanlarını HAM baytlardan okuyan yedek çözümleyici.
//
// NEDEN VAR (gerçek bir vaka)
// Doktora bir danışan, formu macOS Önizleme'de doldurup gönderdi. Önizleme'de
// bütün alanlar dolu görünüyordu; uygulama ise "PDF formundan veri okunmadı;
// alanların doldurulduğundan emin olun" dedi. Suçlama hastanın üstünde kaldı,
// oysa hata bizdeydi.
//
// Ölçtük: aynı dosyayı pypdf altı alanın ALTISINI da doğru okuyor. pdf-lib ise
// dosyanın ESKİ sürümündeki boş alanları okuyor — Önizleme kaydederken yeni
// alan nesnelerini (19-24) düz metin olarak ekliyor, pdf-lib'in çözdüğü çapraz
// başvuru tablosu ise hâlâ eski, boş nesneleri (9-25) gösteriyor. Sonuç:
// getText() her alan için undefined.
//
// Dosyada değerler şöyle duruyor — düz metin, sıkıştırılmamış:
//   19 0 obj << /V (Ali tok) /T <feff006e0061006d0065> /Kids [9 0 R] /FT /Tx >>
// `/T` onaltılık UTF-16BE, `/V` ise sekizlik kaçışlı UTF-16BE ya da düz ASCII.
//
// Burası tam bir PDF çözümleyicisi DEĞİLDİR ve olmaya çalışmaz. Tek işi:
// baytların içinde "adı olan ve değeri olan" form alanı sözlüklerini bulmak.
// Bulamazsa boş döner ve pdf-lib yolu devreye girer; yani bu dosya yalnızca
// veri EKLEYEBİLİR, hiçbir şeyi bozamaz.

// PDF dizgi kaçışları (PDF 32000-1, 7.3.4.2).
const KACIS = { n: 10, r: 13, t: 9, b: 8, f: 12, '(': 40, ')': 41, '\\': 92 };

/** Baytları Latin-1 metne çevirir (parçalı: büyük dosyada yığın taşmasın). */
export function baytlarıLatin1(bytes) {
  let s = '';
  const PARCA = 8192;
  for (let i = 0; i < bytes.length; i += PARCA) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + PARCA));
  }
  return s;
}

/**
 * Düz dizgiyi okur: `s[i]` açılış parantezi olmalı.
 * Dönen: { bytes: number[], end: index } — `end`, kapanış parantezinden SONRASI.
 * İç içe parantezler sayılır; kaçışlar ve sekizlik diziler çözülür.
 */
export function duzDizgiOku(s, i) {
  if (s[i] !== '(') return null;
  const out = [];
  let derinlik = 1;
  let j = i + 1;
  while (j < s.length) {
    const c = s[j];
    if (c === '\\') {
      const n = s[j + 1];
      if (n === undefined) break;
      if (n >= '0' && n <= '7') {
        // Sekizlik: 1-3 hane. UTF-16BE baytları bu biçimde yazılıyor.
        let sek = '';
        let k = j + 1;
        while (k < s.length && sek.length < 3 && s[k] >= '0' && s[k] <= '7') sek += s[k++];
        out.push(parseInt(sek, 8) & 0xff);
        j = k;
      } else if (n === '\n') { j += 2;              // satır devamı: hiçbir şey eklenmez
      } else if (n === '\r') { j += (s[j + 2] === '\n' ? 3 : 2);
      } else if (n in KACIS) { out.push(KACIS[n]); j += 2;
      } else { out.push(n.charCodeAt(0) & 0xff); j += 2; }  // bilinmeyen kaçış: ters bölü düşer
      continue;
    }
    if (c === '(') derinlik++;
    if (c === ')') { derinlik--; if (derinlik === 0) return { bytes: out, end: j + 1 }; }
    out.push(c.charCodeAt(0) & 0xff);
    j++;
  }
  return null; // kapanmamış dizgi: bozuk dosya
}

/**
 * Onaltılık dizgiyi okur: `s[i]` '<' olmalı ve ardından '<' GELMEMELİ
 * (`<<` sözlük açılışıdır). Tek kalan hane '0' ile tamamlanır (spec).
 */
export function onaltilikDizgiOku(s, i) {
  if (s[i] !== '<' || s[i + 1] === '<') return null;
  const son = s.indexOf('>', i + 1);
  if (son < 0) return null;
  const ham = s.slice(i + 1, son).replace(/[^0-9A-Fa-f]/g, '');
  const cift = ham.length % 2 ? ham + '0' : ham;
  const out = [];
  for (let k = 0; k < cift.length; k += 2) out.push(parseInt(cift.slice(k, k + 2), 16));
  return { bytes: out, end: son + 1 };
}

/**
 * Bayt dizisini metne çevirir.
 * BOM (FE FF) varsa UTF-16BE; yoksa Latin-1'e en yakın okuma (PDFDocEncoding
 * ASCII aralığında Latin-1 ile aynıdır ve alan adlarımız ASCII'dir).
 */
export function baytlarıMetne(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let s = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    return s;
  }
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return s;
}

/** `/Ad` belirtecini okur. Dönen: { ad, end }. `/Type` ile `/T` burada ayrışır. */
function adOku(s, i) {
  let j = i + 1;
  let ad = '';
  while (j < s.length && /[A-Za-z0-9#.\-_]/.test(s[j])) ad += s[j++];
  return { ad, end: j };
}

function bosluguAtla(s, i) {
  while (i < s.length && /[\s\0]/.test(s[i])) i++;
  return i;
}

/** `s[i]`'deki dizgiyi (düz ya da onaltılık) okur; dizgi değilse null. */
function dizgiOku(s, i) {
  if (s[i] === '(') return duzDizgiOku(s, i);
  if (s[i] === '<' && s[i + 1] !== '<') return onaltilikDizgiOku(s, i);
  return null;
}

/**
 * Tek bir nesne gövdesinden { ad, deger } çıkarır.
 *
 * SADECE EN DIŞ SÖZLÜKTE arar (derinlik 1). Bu şart: widget nesnelerinin içinde
 * `/MK << ... >>`, `/BS << ... >>` gibi iç sözlükler var ve oralardaki bir
 * `/V`yi alan değeri sanmak sessiz bir hata olurdu.
 */
export function nesnedenAlan(govde) {
  let i = 0, derinlik = 0, ad = null, deger = null;
  while (i < govde.length) {
    const c = govde[i];
    if (c === '(') { const r = duzDizgiOku(govde, i); i = r ? r.end : i + 1; continue; }
    if (c === '<' && govde[i + 1] === '<') { derinlik++; i += 2; continue; }
    if (c === '>' && govde[i + 1] === '>') { derinlik--; i += 2; continue; }
    if (c === '<') { const r = onaltilikDizgiOku(govde, i); i = r ? r.end : i + 1; continue; }
    if (c === '/') {
      const n = adOku(govde, i);
      i = n.end;
      if (derinlik === 1 && (n.ad === 'T' || n.ad === 'V')) {
        const j = bosluguAtla(govde, i);
        const d = dizgiOku(govde, j);
        if (d) {
          if (n.ad === 'T') ad = baytlarıMetne(d.bytes); else deger = baytlarıMetne(d.bytes);
          i = d.end;
        }
      }
      continue;
    }
    i++;
  }
  return ad == null ? null : { ad, deger: deger ?? '' };
}

/**
 * scanFormValues(bytes) -> Map<alanAdı, değer>
 *
 * Ham baytlarda `N G obj ... endobj` bloklarını tarar ve adı olan form
 * alanlarını toplar. Aynı ad birden çok kez geçerse SON ve DOLU olan kazanır:
 * artımlı güncellemede sonraki nesne yenisidir, ve eski boş kopya yeni dolu
 * değeri gölgelememelidir — bu dosyadaki hatanın ta kendisi buydu.
 * Asla istisna fırlatmaz: bozuk dosyada boş Map döner.
 */
export function scanFormValues(bytes) {
  const harita = new Map();
  try {
    const s = typeof bytes === 'string' ? bytes : baytlarıLatin1(bytes);
    const NESNE = /(\d+)\s+(\d+)\s+obj\b([\s\S]*?)\bendobj/g;
    let m;
    while ((m = NESNE.exec(s)) !== null) {
      const alan = nesnedenAlan(m[3]);
      if (!alan) continue;
      if (alan.deger === '' && harita.get(alan.ad)) continue; // boş kopya doluyu ezmesin
      harita.set(alan.ad, alan.deger);
    }
  } catch { /* bozuk dosya: boş Map */ }
  return harita;
}
