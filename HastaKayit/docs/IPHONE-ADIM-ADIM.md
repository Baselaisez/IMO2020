# iPhone'a kurulum — adım adım

Xcode bilmeyenler için. Her adımı sırayla yapın, atlamayın.

Gerekenler: iPhone, telefonu Mac'e bağlayan kablo, bir Apple Kimliği
(ücretsiz olan yeterli).

---

## Yeni bir iPhone'u ilk kez Xcode'a tanıtmak

Yepyeni bir telefon takıldığında Xcode onu çoğu zaman **listede hiç
göstermez** — ve bunun için anlaşılır bir hata vermez. Sebep neredeyse her
zaman aşağıdaki sırada bulunur.

**1. Geliştirici Modu** (telefonda, bir kez)
`Ayarlar > Gizlilik ve Güvenlik > Geliştirici Modu` → açın. Telefon **yeniden
başlar** ve açılışta bir kez daha onay ister. Bu seçenek, telefon Xcode'lu bir
Mac'e hiç bağlanmadıysa menüde **görünmeyebilir**; o zaman önce kabloyu takıp
2. adımı yapın, sonra menüye dönün.

**2. Kablo ve kilit**
- Kablo **veri taşıyan** bir kablo olmalı; bazı ucuz şarj kabloları yalnızca
  güç taşır ve telefon hiç görünmez.
- Telefon **açık ve kilidi açık** olmalı.

**3. "Bu Bilgisayara Güven"**
Telefonda çıkan soruya **Güven** deyin ve telefonun şifresini girin. Soru
çıkmadıysa kabloyu çıkarıp takın. Daha önce yanlışlıkla "Güvenme" denmişse:
`Ayarlar > Genel > Aktar veya iPhone'u Sıfırla > Sıfırla > Konum ve Gizliliği
Sıfırla`, sonra kabloyu yeniden takın.

**4. Mac'te doğrulayın** — Xcode'u açmadan, Terminal'de:

```bash
cd /Users/salihgedik/HastaKayitApp/HastaKayit
npm run ios:check
```

Çıktıda **"Bağlı iPhone: … (iOS …)"** satırını görmelisiniz. Görmüyorsanız
sorun yukarıdaki üç adımdan birindedir; Xcode'a geçmenin anlamı yok.

**5. Xcode telefonu hazırlasın**
Xcode'da `Window > Devices and Simulators` (⇧⌘2). Telefon soldaki listede
görünür ve altında **"Preparing device for development…"** yazar. Bu iş
**ilk seferde uzun sürebilir** (10-30 dakika); bitmeden ▶ düğmesine basmayın.

**6. Xcode yeni iOS'u tanıyor mu?**
Yepyeni bir telefon, yepyeni bir iOS sürümüyle gelir. Xcode eskiyse telefonu
tanımaz ve *"iOS … is not supported by this version of Xcode"* der ya da 5.
adımda sonsuza kadar bekler. Çözüm: **App Store > Xcode > Güncelle**. App
Store daha yeni bir Xcode önermiyorsa önce **macOS'u** güncellemek gerekir.

**7. İmzalama — telefonu hesaba kaydetmek**

Önce takım kimliğini **bir kez** projeye yazın; yoksa Xcode her temiz kopyada
*"Signing for 'App' requires a development team"* der ve hiçbir şey derlenmez:

```bash
npm run ios:team ABCDE12345
```

Kimliği `developer.apple.com > Account > Membership` sayfasındaki **Team ID**
satırında bulursunuz (10 karakter). Gizli bir anahtar değildir. Bir kez yazıp
commit edin — böylece `project.pbxproj` bir daha kendiliğinden değişip
`git pull`'u tıkamaz.

Sonra `npm run ios` Xcode'u açtığında soldaki ağaçtan **App** ▸ **Signing &
Capabilities** sekmesi:
- **Automatically manage signing** işaretli olmalı.
- **Team**: ücretli Apple Developer takımınız.
- "Device not registered" uyarısı çıkarsa yanındaki **Register Device**
  düğmesine basın. Yeni telefon hesaba böyle eklenir (ücretli hesapta yılda
  100 cihaza kadar).

**8. Kurun**
Üstteki cihaz listesinden **yeni telefonu** seçin, **▶** düğmesine basın.
Telefonda ilk açılışta: `Ayarlar > Genel > VPN ve Cihaz Yönetimi > (Apple
Kimliği) > Güven`.

> **Ücretli hesabınız varsa kabloya hiç gerek yok.** Yeni telefonu Xcode'a
> tanıtmak yerine [TestFlight](IPHONE-TESTFLIGHT.md) ile kablosuz kurmak daha
> kolay: yapıyı bir kez yüklersiniz, üç telefon da App Store'dan iner gibi
> kurar ve sonraki güncellemeler de kablosuz gelir. Yukarıdaki adımlar,
> telefona **doğrudan** kurmak istediğinizde geçerlidir.

---

## Uygulama zaten kuruluysa — kısa yol

İlk kurulumu bir kez yaptıysanız her güncellemede baştan başlamanız gerekmez.
Telefon kabloyla bağlıyken Terminal'de:

```bash
cd /Users/salihgedik/HastaKayitApp/HastaKayit
npm run ios
```

Bu tek komut sırayla şunları yapar: ortamı denetler, web katmanını derler,
**sürüm numarasını `package.json`'dan yazar**, Capacitor eşitlemesini yapar ve
Xcode'u açar. Sonra Xcode'da yapılacak tek şey: üstteki cihaz listesinden
telefonu seçip **▶ (Play)** düğmesine basmak.

Telefonda uygulama açıldığında **ana ekranın başlığındaki** sürüm numarasına
bakın ("Hasta Kayıtları" yazısının yanında). `package.json`'daki sürümle aynı
olmalı. Değilse güncelleme telefona gitmemiştir — Xcode'da doğru cihazın seçili
olduğundan emin olup ▶ düğmesine yeniden basın.

Aynı numara Ayarlar ekranında da yazıyor ("Sürüm …" satırı, Aylık Özet'in
hemen üstünde).

> **Bu numara neyi kanıtlar.** Uygulamanın içinde gördüğünüz sürüm,
> `package.json`'dan derleme anında gömülür; yani **web katmanının güncel
> olduğunu** gösterir — doktorun kullandığı her şey orada. iOS'un kendi
> kaydettiği sürüm (Ayarlar > Genel > iPhone Depolama'da görünen) ayrı bir
> yerden, `project.pbxproj`'tan gelir.
>
> O ikincisi 5.19.0'a kadar elle yazılıydı ve **5.9.1'de kalmıştı**: 5.18.0
> kaynağından derlenen uygulama iOS'a kendini 5.9.1 diye tanıtıyordu. Artık
> `npm run sync` (dolayısıyla `npm run ios`) o numarayı da her seferinde
> `package.json`'dan yazıyor, böylece iki yer birbirini tutuyor.

---


## ADIM 1 — Terminal'de hazırlık

**Terminal**'i açın (⌘ + Boşluk → `Terminal` yazın → Enter).

Aşağıdaki satırları **tek tek** yapıştırın, her birinden sonra Enter'a basın ve
bitmesini bekleyin. Bir satır bitmeden diğerine geçmeyin.

```bash
cd /Users/salihgedik/HastaKayitApp/HastaKayit
```

> **Yol sizde farklıysa** kendi proje klasörünüzü yazın. Doğru klasörde
> olduğunuzu şununla teyit edin — bir sürüm numarası yazmalı, hata değil:
>
> ```bash
> node -p "require('./package.json').version"
> ```

```bash
git pull
```
```bash
rm -rf node_modules
```
```bash
npm install
```
> Bu 2-3 dakika sürer. Sarı `warn` yazıları normaldir, hata değildir.

```bash
npm run ios:reset
```
> Bu da birkaç dakika sürer. Sonunda `✅ capacitor-swift-pm 8.0.0 çözümlendi.`
> yazmalı.

```bash
npm run ios
```
> Xcode kendiliğinden açılır. Terminal'i kapatmayın, kenara alın.

---

## ADIM 2 — Telefonu bağlayın

1. iPhone'u kabloyla Mac'e takın.
2. Telefonda **"Bu bilgisayara güvenilsin mi?"** çıkar → **Güven**'e basın.
3. Telefonun şifresini girin.

---

## ADIM 3 — Telefonda Geliştirici Modu'nu açın

Bu adım **zorunludur**. Yapılmazsa uygulama telefona kurulmaz.

Telefonda:

1. **Ayarlar**
2. **Gizlilik ve Güvenlik**
3. En alta kaydırın → **Geliştirici Modu**
4. Anahtarı **açın**
5. Telefon yeniden başlamak isteyecek → **Yeniden Başlat**
6. Telefon açılınca ekranda **"Geliştirici Modunu Aç"** çıkar → **Aç** → şifrenizi girin

> **"Geliştirici Modu" seçeneğini göremiyorsanız:** telefon Mac'e bağlıyken
> ADIM 6'yı bir kez deneyin (▶ düğmesi). Xcode bir kez denedikten sonra bu
> seçenek Ayarlar'da belirir. Sonra buraya dönüp açın.

---

## ADIM 4 — Xcode penceresini tanıyın

Xcode açıldığında ekranda şunlar var:

- **Sol üstte** ▶ (başlat) ve ■ (durdur) düğmeleri
- **Üst ortada** `App  >  iPhone` yazan bir bölüm → burası **cihaz seçici**
- **Solda** uzun bir dosya listesi
- **Sağda** kod

Şimdilik hiçbir şeye dokunmayın.

---

## ADIM 5 — Apple Kimliğinizi tanıtın (yalnızca ilk seferde)

1. **Sol panelde en üstteki mavi ikonlu `App`** yazısına tıklayın.
   (En üstte, listenin ilk satırı.)
2. Ortada bir bölüm açılır. Orada **TARGETS** başlığının altındaki **`App`**'e tıklayın.
3. Üstteki sekmelerden **`Signing & Capabilities`**'e tıklayın.
4. **`Automatically manage signing`** kutusu **işaretli** olmalı. Değilse işaretleyin.
5. **`Team`** yazan satırdaki açılır menüye tıklayın:
   - Listede adınız varsa (örn. **`Salih Gedik (Personal Team)`**) onu seçin.
   - Liste boşsa **`Add Account…`** düğmesine basın → Apple Kimliğiniz ve
     şifrenizle giriş yapın → pencereyi kapatın → tekrar **Team** menüsünden
     adınızı seçin.
6. Altta kırmızı bir hata kalmamalı.

> **`Failed to register bundle identifier` hatası çıkarsa:** hemen üstteki
> **`Bundle Identifier`** kutusundaki yazıyı silip şunu yazın:
> `com.salihgedik.hastakayit`
> (Başka bir şey değiştirmeyin.)

---

## ADIM 6 — Telefonu seçin ve çalıştırın

1. **Üst ortadaki** `App  >  iPhone` bölümünde, **sağdaki** kısma tıklayın.
2. Açılan listede **kendi telefonunuzun adını** seçin
   (genelde "iPhone" ya da "Salih'in iPhone'u" gibi).
3. Klavyeden **Shift + ⌘ + K** tuşlarına basın. (Temizlik — birkaç saniye sürer.)
4. **Sol üstteki ▶ düğmesine** basın.

Şimdi bekleyin. Üstte "Building..." yazar, **ilk derleme 5-10 dakika sürebilir.**
Bilgisayar yavaşlayabilir, normaldir. Sonunda **"Build Succeeded"** yazmalı ve
uygulama telefonda kendiliğinden açılmalı.

---

## ADIM 7 — Telefonda "güvenilmeyen geliştirici" uyarısı

Uygulama açılmayıp **"Untrusted Developer" / "Güvenilmeyen Geliştirici"**
derse:

1. Telefonda **Ayarlar**
2. **Genel**
3. **VPN ve Aygıt Yönetimi**
4. **Apple Development: (e-posta adresiniz)** satırına dokunun
5. **Güven**'e basın

Sonra uygulamayı ana ekrandan normal şekilde açın.

---

## ADIM 8 — Uygulamayı ilk açış

1. **PIN belirleyin** (4-6 rakam). Bu PIN'i unutmayın — veriler ona bağlı.
2. **Face ID** sorarsa izin verin.
3. **Bildirim izni** sorarsa **İzin Ver**'e basın (randevu hatırlatmaları için).

Hazır.

---

## 7 gün kuralı — hangi hesapta geçerli

**Ücretli Apple Developer Program üyeliğiniz varsa bu bölüm sizi İLGİLENDİRMEZ.**
Ücretli hesapta imza bir yıl geçerlidir; uygulama kendiliğinden kapanmaz.

Yalnızca **ücretsiz** Apple Kimliğiyle (*Personal Team*) kurulan uygulama
**7 gün sonra açılmaz olur** ve her telefonda kabloyla yeniden kurulması
gerekir.

Hangisinde olduğunuzu Xcode söyler: `Signing & Capabilities` sekmesindeki
**Team** satırında adınızın yanında *(Personal Team)* yazıyorsa ücretsiz
hesaptasınız.

Ücretli hesapta üç telefona da **kablosuz** kurmanın yolu:
[IPHONE-TESTFLIGHT.md](IPHONE-TESTFLIGHT.md).

## Bir yerde takılırsanız

Terminal'de şunu çalıştırın:

```bash
npm run ios:build
```

Ekrana çıkan yazının tamamını kopyalayıp gönderin. Hatanın ne olduğu orada
yazar.
