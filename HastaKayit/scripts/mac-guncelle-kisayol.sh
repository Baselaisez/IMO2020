#!/bin/bash
# Masaüstüne ÇİFT TIKLANABİLİR bir güncelleyici koyar.
#
# NEDEN VAR (gerçek bir kısır döngü)
# Doktorun Mac'i 5.9.1'de kalmıştı. `npm run guncelle` komutunu tam da bunun
# için yazdık — ama o komut 5.16.0 ile geldiği için 5.15.0'daki bir makinede
# "Missing script: guncelle" diyor. Yani güncellemeyi kolaylaştıran araç,
# ancak güncelledikten SONRA ortaya çıkıyor.
#
# Masaüstündeki bu dosya döngüyü kırar: içinde sürümden bağımsız adımlar var
# ve bir kez konduktan sonra bir daha Terminal'e komut yazılmıyor. Çift
# tıkla -> günceller -> uygulamayı açar.
#
# Kullanım:  bash scripts/mac-guncelle-kisayol.sh [proje-klasoru]
#
# Parametre normalde gerekmez; varsayılan, bu betiğin bulunduğu projedir.
# Testler ONU kullanır: üretilen dosyayı sahte bir projeye yöneltip GERÇEKTEN
# çalıştırabilmek için. Davranışı yalnızca kaynağa bakarak sınamak yetmiyordu —
# kontrolü `if false &&` ile devre dışı bıraktığımda testler kaçırdı.
set -u

PROJE="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
PROJE="$(cd "$PROJE" && pwd)" || { echo "Proje klasörü bulunamadı: ${1:-}"; exit 1; }
DESKTOP="${HOME}/Desktop"
# Dosya adı KASTEN ASCII: Türkçe harfli .command dosyaları bazı Finder /
# Terminal eşleşmelerinde sorun çıkarabiliyor ve bu dosyanın tek işi
# "her zaman çalışmak".
HEDEF="${DESKTOP}/Hasta Kayit Guncelle.command"

mkdir -p "$DESKTOP" || { echo "Masaüstü klasörü oluşturulamadı: $DESKTOP"; exit 1; }

# $PROJE genişletilir (yol gömülür); geri kalan her şey kaçışlıdır, yani
# üretilen dosyanın İÇİNDE çalışır, burada değil.
cat > "$HEDEF" <<EOF
#!/bin/bash
# Hasta Kayit — guncelle ve baslat. Bu dosyaya CIFT TIKLAYIN.
# Bu dosya scripts/mac-guncelle-kisayol.sh tarafindan uretildi; elle duzenlemeyin.

cd "$PROJE" || {
  echo "Proje klasoru bulunamadi: $PROJE"
  echo "Klasor tasindiysa projede 'npm run mac:guncelle-kisayol' calistirip bu dosyayi yenileyin."
  read -n 1 -s -r -p "Kapatmak icin bir tusa basin..."
  exit 1
}

# SURUMDEN BAGIMSIZ ADIM. 'guncelle' komutu 5.16.0 ile geldi; daha eski bir
# surumde duran makinede yok. Varligini SINAMAK icin komutu CALISTIRMAK olmaz
# (yan etkisi var ve sonra bir daha calisacak), bu yuzden package.json'a bakilir.
if ! node -e "var s=require('./package.json').scripts||{};process.exit(s.guncelle?0:1)" 2>/dev/null; then
  echo ">>> Bu surumde 'guncelle' komutu yok; bir kerelik elle cekiliyor."
  git checkout -- package-lock.json 2>/dev/null
  git pull || {
    echo
    echo "GUNCELLEME INMEDI. Pencereyi kapatmayin; ekranin fotografini gonderin."
    read -n 1 -s -r -p "Kapatmak icin bir tusa basin..."
    exit 1
  }
fi

npm run guncelle || {
  echo
  echo "GUNCELLEME BASARISIZ. Pencereyi kapatmayin; ekranin fotografini gonderin."
  read -n 1 -s -r -p "Kapatmak icin bir tusa basin..."
  exit 1
}

npm run mac
EOF

chmod +x "$HEDEF" || { echo "Calistirma izni verilemedi: $HEDEF"; exit 1; }
echo "Masaustune kondu: $HEDEF"
echo "Artik guncellemek icin o dosyaya CIFT TIKLAMAK yeterli."
