# BaşarSoft OL

Bu proje BaşarSoft için Cahit Karahan'ın katkılarıyla geliştirilmiştir.

Bu proje, harita üzerinde çizim yapma, kaydetme, sorgulama ve gösterme işlevlerini gerçekleştiren basit bir web uygulamasıdır. OpenLayers ile çalışır. Varsayılan kayıt alanı tarayıcıdır. ASP.NET Web API isteğe bağlıdır.

[TIKLA VE ŞİMDİ DENE](https://theomgdev.github.io/sample-ol)

## Kurulum

Yerel kayıt için siteyi HTTP üzerinden sunmanız yeterli. Kendi API’nizi bağlamak için şu adımları izleyin.

1. Bu repoyu klonlayın ya da indirin. Eğer localde çalışacaksanız bilgisayarınızda **.Net 7 SDK** yüklü olmalıdır. Yüklemek için [buraya](https://dotnet.microsoft.com/download/dotnet/7.0) tıklayın.
2. Proje klasörüne girin.
3. `dotnet run` ile localde API sunucunuzu başlatın veya API klasöründe bulunan dosyaları bir IIS sunucusuna kopyalayın.
4. main.js dosyasını açın ve 3. satırda bulunan `baseApiUrl` değişkeninin değerini eğer localde çalışıyorsanız http://localhost:5062/drawings/ olarak aksi taktirde kendi IIS sunucunuzun adresi ile değiştirin. '/' karakteri ile bitmesine dikkat edin.
5. index.html dosyasını bir tarayıcıda açın veya bir web sunucusuna kopyalayın.

## Kullanım

Draw a line ile çizimi başlatın. Haritaya en az iki nokta ekleyin ve Finish ile çizgiyi tamamlayın. Ad ve numara verip kaydedin. Saved lines bölümünde çizgileri arayabilir, haritada görebilir, koordinatlarını inceleyebilir ve GeoJSON olarak indirebilirsiniz. Harita altlığı OpenStreetMap üzerinden yüklenir.

## API

Projede kullanılan API'nin detaylarına aşağıdan ulaşabilirsiniz:

- http://localhost:5062/drawings/getall: Bu endpoint, txt-json dosyasındaki tüm çizimleri getirir. GET metodu ile çalışır ve herhangi bir parametre almaz.
- http://localhost:5062/drawings/getbyid/{id}: Bu endpoint, txt-json dosyasındaki belirli bir id'ye sahip olan çizimi getirir. GET metodu ile çalışır ve id parametresi alır.
- http://localhost:5062/drawings/create: Bu endpoint, txt-json dosyasına yeni bir çizim ekler. POST metodu ile çalışır ve body olarak Name (string), Number (integer) ve Coordinates (array of objects) alanlarını alır.
- http://localhost:5062/drawings/update: Bu endpoint, txt-json dosyasındaki belirli bir id'ye sahip olan çizimi günceller. PUT metodu ile çalışır ve body olarak Id (integer), Name (string), Number (integer) ve Coordinates (array of objects) alanlarını alır.
- http://localhost:5062/drawings/delete/{id}: Bu endpoint, txt-json dosyasındaki belirli bir id'ye sahip olan çizimi siler. DELETE metodu ile çalışır ve id parametresi alır.

API'nin kullanımına dair bir Postman koleksiyonunu da [burada](https://github.com/theomgdev/sample-ol/blob/master/Tests/Ba%C5%9FarSoft%20OL.postman_collection.json) bulabilirsiniz. Bu koleksiyon, API'nin nasıl çağrılacağına ve hangi sonuçları döndüreceğine dair örnekler içerir.

## Lisans

Bu projenin lisansı BaşarSoft'a aittir. BaşarSoft'un izni olmadan bu projeyi kullanamazsınız.
