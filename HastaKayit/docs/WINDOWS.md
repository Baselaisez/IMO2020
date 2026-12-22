# Windows sürümü

Hasta Kayıt'ın masaüstü sürümü Electron ile çalışır ve **aynı `www/` çıktısını**
kullanır — iPhone, Mac ve Samsung ile tek kod tabanı. Windows'a özgü olan tek
şey paketleme ve verinin durduğu klasör.

> **Durum — nereye kadar denendi.** `npm run win:dist` bir Linux kabında
> çalıştırıldı ve **son adıma kadar geldi**:
>
> - Electron'un win32-x64 sürümü indirildi ve açıldı,
> - `dist-win/win-unpacked/Hasta Kayıt.exe` üretildi (210 MB),
> - NSIS yükü paketlendi (`hastakayit-5.24.0-x64.nsis.7z`, 94 MB),
> - electron-builder ayarları olduğu gibi kabul edildi:
>   `target=nsis … oneClick=false perMachine=false`.
>
> Yalnızca **en son adım** başarısız oldu: `wine process failed ENOENT`.
> Kurulum dosyasını bağlayan NSIS ve simgeyi `.exe` içine gömen rcedit,
> Linux'ta **Wine** istiyor; bu kapta Wine kurulu değil. Yani ayarlar doğru,
> eksik olan tek şey derlemenin yapıldığı makine.
>
> **Bir Windows makinede (ya da Wine kurulu bir Linux'ta) `npm run win:dist`
> çalıştırın.** Orada son adım da tamamlanır. Kurulum dosyası bir Windows
> makinede açılıp denendiğinde aşağıdaki "Bilinen boşluklar" bölümü
> güncellensin.

## Çalıştırma (geliştirme)

```powershell
cd HastaKayit
npm install
npm run win
```

`npm run win`, ortak `npm run start` komutunun takma adıdır: önce `www/`
derlenir, sonra Electron açılır. (`npm run mac` da aynı şeyi yapar — ad
yanıltıcıydı, ikisi de artık `start`'a bağlı.)

## Kurulum dosyası üretmek

```powershell
npm run win:dist
```

Çıktı: `dist-win/HastaKayit-<sürüm>-kurulum.exe`

Kurulum NSIS tabanlıdır ve bilinçli olarak şöyle ayarlandı:

| Ayar | Değer | Neden |
|---|---|---|
| `perMachine` | `false` | Kullanıcı klasörüne kurar. **Yönetici parolası sormaz** — muayenehanedeki dizüstünde doktorun yönetici hakkı olmayabilir. |
| `oneClick` | `false` | Sihirbaz açılır, klasör seçilebilir. Sessiz kurulum "nereye kuruldu?" sorusunu doğurur. |
| `language` | `1055` | Sihirbaz Türkçe. |
| Kısayol | Masaüstü + Başlat menüsü | Doktor uygulamayı masaüstünden açacak. |

Çıktı `dist-win/` klasörüne gider, `dist-mac/`'e **değil**: aynı klasöre
yazsalardı bir Windows derlemesi oradaki `.dmg`'yi sessizce ezerdi.

### Simge

`resources/icon.ico`, `npm run icons` ile diğer platformların simgeleriyle
**aynı çizimden** üretilir. Windows simgeye maske uygulamadığı için macOS
sürümündeki yuvarlak kare kırpılıp tuvali dolduracak hâle getirilir; aksi hâlde
görev çubuğunda komşularından küçük görünürdü. 16/24/32/48/64/128/256 piksel
girdileri vardır — eksik bir boyutu Windows en yakınından ölçekler ve simge
bulanık çıkar.

## Verinin konumu

```
%USERPROFILE%\HastaKayit\
    hastakayit.sqlite      ← bütün hasta kayıtları
    daily\                 ← günlük otomatik yedekler
    backups\               ← elle alınan yedekler
```

Mac'te bu klasör `~/Library/Application Support/HastaKayit` altındadır; Windows
yolu eski kurulumlarla uyumlu kalsın diye `%USERPROFILE%` altında bırakıldı.

**Yedek almadan bu klasörü silmeyin.** Uygulamayı kaldırmak veritabanını
silmez, ama klasörü elle silmek siler.

## Samsung ile eşitleme — Mac GEREKMİYOR

`SAMSUNG-ESITLEME.md` Mac'i bir **köprü** olarak anlatır. O köprü yalnızca
**iPhone** denkleme girdiğinde gereklidir: iPhone Syncthing'i kullanamaz,
Samsung da iCloud'u, ve ikisine birden erişebilen tek cihaz Mac'tir.

Elinizde yalnızca **Samsung + Windows** varsa köprüye gerek yok. Syncthing iki
cihazı **doğrudan** birbirine bağlar — hesap yok, bulut yok, veri
muayenehaneden çıkmaz:

```
  Samsung  ⇄  Syncthing  ⇄  Windows
```

Telefon evde, bilgisayar muayenehanede olsa bile çalışır; Syncthing iki cihazı
internet üzerinden bulur.

Kurulum: `SAMSUNG-ESITLEME.md` içindeki **3., 4., 5. ve 6. adımları** uygulayın
(dosya izni, Syncthing kurulumu, cihazları eşleştirme, klasörü paylaşma).
**7. adımı atlayın** — o adım Mac'e klasörü tanıtır.

Windows tarafında Mac'tekinin yerine şunu yapın:

1. Syncthing'i Windows'a kurun: <https://syncthing.net/downloads/>
2. Syncthing'in Samsung'la paylaştığı klasörü not edin
   (ör. `C:\Users\<siz>\Sync\HastaKayit`).
3. Uygulamada **Ayarlar & Yedekleme → 🔄 Cihazlar Arası Eşitleme → Açık**.
4. **📁 Klasör Seç** → o klasörü seçin → **💾 Klasörü Kaydet**.
5. **🔄 Şimdi Eşitle**.

Sonrası kendiliğinden: kilit açıldıktan ~3 sn sonra bir kez, uygulama açıkken
her ~5 dakikada bir, bir kayıt değiştikten ~15 sn sonra.

> **Syncthing açık olmalı.** İki cihazda da çalışmıyorsa dosya taşınmaz.
> Android'de Syncthing'in arka planda çalışmasına izin verin, yoksa telefon onu
> uyutur ve eşitleme sessizce durur.

Google Drive, Dropbox ya da OneDrive'ın Windows istemcisi de aynı işi görür:
uygulama yalnızca **bir klasöre** yazar, o klasörü buluta taşımak istemcinin
işidir. Bunun için Google hesabı bağlamak, OAuth kurmak ya da uygulamayı
Google'da yayınlamak **gerekmez**.

## Güncelleme

```powershell
cd HastaKayit
npm run guncelle
```

Betik `git pull` yapar, **başarısız olursa DURUR** (sessizce eski sürümü
derlemek en pahalı hataydı), Electron'un sağlamlığını sınar ve gerekirse
onarır, sonra derler.

Windows'ta onarım adımı kabuk aracı kullanmaz: `unzip` ve `printf` Windows'ta
kurulu gelmez, bu yüzden indirme Node'un kendi `fetch`'i, arşivi açma da zaten
bağımlılık olan `fflate` ile yapılır. (macOS yolu `unzip` kullanmaya devam
ediyor; `fflate` dosya kipini taşımaz ve orada Electron'un ikilisi
çalıştırılabilir olmak zorunda.)

## Bilinen boşluklar

- **Kurulum dosyası bir Windows makinede hiç denenmedi.** Linux'taki deneme son
  adımda (Wine) durdu; bkz. yukarıdaki "Durum". Kurulum ilk kez bir Windows
  makinede açıldığında bu satır güncellensin.
- **Simgenin `.exe` içine gömüldüğü doğrulanmadı.** Simgeyi gömen rcedit de
  Wine istiyor. `resources/icon.ico`'nun kendisi geçerli (testle sınanıyor),
  ama görev çubuğunda doğru göründüğü Windows'ta bakılmalı.
- **Kod imzalama yok.** İmzasız bir `.exe` için Windows SmartScreen
  "Bilinmeyen yayıncı" uyarısı gösterir; **Daha fazla bilgi → Yine de çalıştır**
  ile geçilir. Gerçek bir imza sertifikası yıllık ücretlidir ve tek kullanıcılı
  bir uygulama için gerekli değildir.
- **Otomatik güncelleme yok.** Güncelleme `npm run guncelle` ile elle yapılır;
  Mac'teki çift tıklanabilir kısayolun (`mac:guncelle-kisayol`) Windows
  karşılığı henüz yok.
- **Sesli yazma** Mac'te macOS dikte özelliğini kullanır. Windows'ta karşılığı
  denenmedi.
