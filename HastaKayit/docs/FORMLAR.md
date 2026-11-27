# Hasta formları (PDF ve Word)

Ayarlar ekranındaki **📄 Boş Form (PDF)** ve **📝 Boş Form (Word)** düğmeleri,
hastaya gönderilecek "Danışan Kayıt Formu"nu üretir. Hasta doldurup geri
gönderir; **📥 İçe Aktar** ile dosya okunup hasta kaydına dönüşür.

Alanlar: İsim Soyisim, Anne Adı, Doğum Tarihi, İkametgah, Telefon,
Şikayet / Hastalık + vesikalık fotoğraf alanı.

## Punto

Danışanlar yaşlı olduğu için formda hiçbir şey küçük değil. İki dosya da aynı
puntoları kullanır ki tek belge gibi dursun:

| | PDF | Word |
|---|---|---|
| Başlık | 24 pt | 24 pt |
| Alan etiketi | 16 pt | 16 pt |
| Hastanın yazdığı metin | 16 pt | 16 pt |
| Açıklama satırı | 14 pt | 14 pt |

Word sürümünde satır yükseklikleri de büyütüldü (~1,8 cm; şikayet alanı
~3,7 cm) — elle doldurulduğunda yazacak yer kalsın diye.

## PDF neden kendi yazı tipini taşıyor

pdf-lib'in yerleşik yazı tipi (Helvetica/WinAnsi) **ş, ğ, ı, İ harflerini
kodlayamaz**. Eskiden bu yüzden etiketler ASCII'ye katlanıyordu: hastanın eline
"Danisan Kayit Formu", "Isim Soyisim", "Sikayet" yazan bir form gidiyordu.
Daha kötüsü, alanların varsayılan görünümü de Helvetica'yı gösterdiği için
hasta "Ayşe" yazdığında harf çizilemiyordu.

Artık forma indirgenmiş bir Unicode yazı tipi gömülü: **Liberation Sans**,
SIL OFL 1.1, yalnızca gereken harflerle **~17 KB** (tam hâli 401 KB).
Yeniden üretmek için: `python3 resources/make-pdf-font.py`.

İki incelik, ikisi de sessiz bozulma kaynağıydı:

- **NeedAppearances açık.** Bu bayrak olmadan Önizleme (Preview) ve bazı telefon
  okuyucularında hasta yazar ama ekranda hiçbir şey görünmez.
- **`save({ updateFieldAppearances: false })`.** pdf-lib'in varsayılan kaydı,
  alan görünümlerini yeniden üretirken yazı tipini Helvetica'ya geri yazıyor ve
  yukarıdaki düzeltmeyi ezip geçiyordu.

## Doğrulama

`npm test` içindeki `test/forms.test.mjs` dosyası **üretilen dosyanın kendisini**
sınar, kodu değil:

- altı alan da var, hiçbiri salt-okunur değil, şikayet alanı çok satırlı
- NeedAppearances açık
- her alanın yazı tipi LiberationSans (Helvetica değil) — bu, yukarıdaki
  `save()` hatasının regresyon testidir
- her alan A4 sayfasının içinde kalıyor (punto büyütülünce test önce kırılır)
- "Ayşe Işıl Yılmaz", "İstanbul, Şişli" gibi Türkçe değerler yazılıp geri
  okunuyor; doğum tarihi veritabanı biçimine çevriliyor
- Word formu da doldurulup geri okunuyor
- bozuk/PDF olmayan dosya çökertmiyor, boş sonuç veriyor

## macOS Önizleme'de doldurulan formlar (5.17.0'da düzeltildi)

Bir danışan formu macOS **Önizleme**'de doldurup gönderdi. Önizleme'de altı
alanın altısı da doluydu; uygulama ise *"PDF formundan veri okunmadı; alanların
doldurulduğundan emin olun"* dedi. Hata hastada değil, bizdeydi.

**Sebep.** Önizleme kaydederken doldurulmuş alan nesnelerini dosyaya düz metin
olarak ekliyor, ama kullandığımız kütüphane (pdf-lib) dosyanın çapraz başvuru
tablosunu çözerken **eski, boş** alanları buluyor. Sonuç: her alan için
`undefined`. Hiçbir yerde istisna oluşmuyor, hiçbir şey kırılmıyor — veri
sessizce kayboluyor. Aynı dosyayı pypdf sorunsuz okuyor, yani dosya bozuk değil.

**Çözüm.** `src/js/pdf-rescue.js`: ham baytlarda `N G obj … endobj` bloklarını
tarayıp adı ve değeri olan form alanlarını toplayan küçük bir okuyucu. Tam bir
PDF çözümleyicisi değildir ve olmaya çalışmaz. `parseForm` önce bunu dener,
bulamazsa pdf-lib'e düşer — yani yalnızca veri **ekleyebilir**, pdf-lib'in doğru
okuduğu hiçbir alanı boşaltamaz.

Taramanın bilmesi gereken üç incelik, üçü de gerçek dosyadan çıktı:

1. Alan adı onaltılık UTF-16 (`/T <feff006e0061006d0065>`), değer ise sekizlik
   kaçışlı UTF-16 (`/V (\376\377\000S\000ü…)`) olarak yazılıyor.
2. `/Type` içindeki `/T`, alan adı sanılmamalı — ad belirteci tam eşleşmeli.
3. Aynı alanın biri boş biri dolu iki kopyası bulunabiliyor; **dolu olan
   kazanır**, sırası ne olursa olsun.

## Görünmez çöp karakterler

Aynı formun tanı alanında dört adet **U+FFFC** (OBJECT REPLACEMENT CHARACTER)
vardı. Apple cihazlarında yazarken giriyor, ekranda hiçbir şey göstermiyor, ama
hasta kartına kaydedilip aramada ve Excel aktarımında taşınıyordu.

`form-fields.cleanFieldValue` artık bu sınıf karakterleri (U+FFF9–U+FFFC,
sıfır genişlikliler, yön işaretleri, denetim karakterleri) siliyor. **Hem PDF
hem Word** yolu aynı temizlikten geçiyor: aynı çöp iPhone'da doldurulmuş bir
`.docx`'ten de gelebilir.

Satır sonları bilerek boşluğa dönüştürülüyor: tanı alanı tek satırlık bir
`input`, korunsalardı kart ekranında kaybolur, Excel'de hücreyi bölerlerdi.
