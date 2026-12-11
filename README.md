# Kaynaşalım — Görüntülü Sohbet Başlangıç Projesi

Bu proje Node.js, Socket.IO ve WebRTC ile hazırlanmış temel bir bire bir görüntülü sohbet uygulamasıdır.

## Özellikler
- Rastgele kullanıcı eşleştirme kuyruğu
- Tarayıcı üzerinden kamera ve mikrofon
- WebRTC ile bire bir görüntü/ses aktarımı
- Mikrofon ve kamera açma/kapatma
- Sonraki kişiye geçme ve sohbeti bitirme
- Eşleşen kişiler arasında yazılı mesajlaşma
- Mobil uyumlu arayüz

## Bilgisayarda çalıştırma

1. Node.js 18 veya üzeri sürümü yükle: https://nodejs.org/
2. ZIP dosyasını klasöre çıkar.
3. Klasörün içinde terminal aç.
4. Bağımlılıkları yükle:

   ```bash
   npm install
   ```

5. Sunucuyu başlat:

   ```bash
   npm start
   ```

6. Tarayıcıda `http://localhost:3000` adresini aç.

İki farklı kullanıcıyı test etmek için aynı adresi iki ayrı tarayıcıda veya gizli pencerede aç.

## İnternete yayınlama

- Node.js çalıştırabilen bir sunucuya deploy et.
- `npm start` komutunu çalıştır.
- HTTPS etkinleştir. Tarayıcılar kamera/mikrofon erişimini localhost dışında güvenli bağlantı (HTTPS) gerektirerek sınırlar.
- Üretim ortamında TURN sunucusu ekle. Sadece STUN kullanımı bazı ağlarda bağlantı kurmaya yetmez.
- Birden fazla sunucu örneği çalıştıracaksan Socket.IO için paylaşımlı adapter ve ortak eşleştirme kuyruğu gerekir.

## Önemli üretim notları

Bu bir başlangıç sürümüdür; herkese açık kullanıma açmadan önce:
- Kullanım koşulları, gizlilik metni, yaş sınırı ve açık rıza akışını ekle.
- Engelleme, şikâyet, moderasyon ve kötüye kullanım önleme sistemi ekle.
- Hız sınırlama, bağlantı güvenliği ve sunucu log politikası uygula.
- TURN hizmeti ve ölçeklenebilir eşleştirme altyapısı kur.
- Kullanıcılara ekran kaydı yapılmadığına dair yanlış bir güvence verme; tarayıcı dışında kayıt yapılmasını teknik olarak bütünüyle engelleyemezsin.

## Dosyalar
- `server.js`: Express ve Socket.IO sinyalleşme/eşleştirme sunucusu
- `public/index.html`: Arayüz
- `public/style.css`: Tasarım
- `public/app.js`: WebRTC istemci kodu


## Kamera açılmıyorsa

- Siteyi `http://localhost:3000` veya HTTPS üzerinden aç; HTML dosyasına çift tıklama.
- Chrome site ayarlarında Kamera ve Mikrofon izinlerini kontrol et.
- Kamera başka bir programda (Zoom, Teams, OBS vb.) açıksa kapat.
- Yeni sürüm, mikrofon izni verilmemiş olsa bile kamerayı tek başına açmayı dener.
- Tarayıcı konsolunda (F12 → Console) görünen hata ayrıntıları tanı koymaya yardımcı olur.
