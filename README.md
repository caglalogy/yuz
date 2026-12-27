# Yüz

YDS'ye hazırlık uygulaması. iPhone'a ve Mac'e kurulur, internetsiz çalışır.

Sorular, kelime kartları ve dersler özgündür; yapay zekâyla yazılıp denetlenmiştir. ÖSYM ile bağlantısı yoktur.

- Derleme adımı yok: klasörü bir web sunucusunda açmak yeter (`python3 -m http.server`).
- Testler: `node --test test`
- Hesaplar isteğe bağlıdır: `server/schema.sql` bir Supabase projesinde çalıştırılır, adres ve herkese açık anahtar `js/config.js` dosyasına yazılır.
- Her yayında `sw.js` içindeki `V` değiştirilir.
