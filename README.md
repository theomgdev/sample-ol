# BaşarSoft OL

Bu proje BaşarSoft için Cahit Karahan'ın katkılarıyla geliştirilmiştir.

OpenLayers ile haritada çizim yapabilir, kayıtları sorgulayabilir ve koordinatları inceleyebilirsiniz. Katmanlar, çizim formu, kayıt tablosu ve koordinat penceresi aynı harita üzerinde bağımsız çalışır. Varsayılan kayıt alanı tarayıcıdır. ASP.NET Web API isteğe bağlıdır.

[TIKLA VE ŞİMDİ DENE](https://theomgdev.github.io/sample-ol)

## Kurulum

Yerel kayıt için siteyi HTTP üzerinden sunmanız yeterli. Kendi API’nizi bağlamak için şu adımları izleyin.

1. Bu repoyu klonlayın ya da indirin. Eğer localde çalışacaksanız bilgisayarınızda **.Net 7 SDK** yüklü olmalıdır. Yüklemek için [buraya](https://dotnet.microsoft.com/download/dotnet/7.0) tıklayın.
2. Proje klasörüne girin.
3. `dotnet run` ile localde API sunucunuzu başlatın veya API klasöründe bulunan dosyaları bir IIS sunucusuna kopyalayın.
4. main.js dosyasını açın ve 3. satırda bulunan `baseApiUrl` değişkeninin değerini eğer localde çalışıyorsanız http://localhost:5062/drawings/ olarak aksi taktirde kendi IIS sunucunuzun adresi ile değiştirin. '/' karakteri ile bitmesine dikkat edin.
5. Proje kökünde `python -m http.server 4173 --bind 127.0.0.1` komutunu çalıştırın ve [haritayı](http://127.0.0.1:4173/) açın. API ayrı bir sunucudaysa istemci adresi için CORS ayarlarını kontrol edin.

## Kullanım

Haritaya sağ tıklayarak ilk noktayı seçin veya Çizim aracını açın. En az iki nokta yerleştirin. Son noktaya çift tıklayın ya da yerleştirdiğiniz son noktadan sonra sağ tıklayın. Enter ve Bitir aynı işi yapar. Ad ve numarayı girerken kayıt tablosunu açık tutabilirsiniz.

Başlıktan sürükleyerek pencereleri taşıyın. Sağ alt köşeden boyutlandırın. Başlığa çift tıklayarak pencereyi büyütün. Görev çubuğu küçülttüğünüz pencereleri geri getirir. Telefonda araçlar arasında geçiş yaparken açık form korunur. Kaydedilmeyen taslaklar sayfa yenilendiğinde silinir.

| Kısayol | İşlem |
| --- | --- |
| D | Çizim |
| R | Kayıt tablosu |
| L | Katmanlar |
| Ctrl Z | Son noktayı geri al |
| Esc | Aktif çizimi iptal et veya pencereyi küçült |

Kayıtlarda ad veya numaraya göre arama yapın. Sütun başlıkları sıralamayı değiştirir. Çizginin üzerini seçerek EPSG:4326 veya EPSG:3857 koordinatlarını inceleyin. Satırdan tek bir çizgiyi, Dışa aktar düğmesinden filtreye uyan kayıtların tamamını GeoJSON olarak indirebilirsiniz. Mesafe yerleştirilen noktalar arasındaki çizgiyi izler.

OpenLayers 10.6.1 dosyaları ve lisansı `lib/ol` dizininde bulunur. Harita altlığı OpenStreetMap üzerinden yüklenir. İsteğe bağlı kayıt sunucusu yapılandırılmadığında çizgiler o tarayıcıda tutulur.

Çizgi seçiliyken veya bir alana yazarken imleci haritanın üzerine getirip tekerlekle yakınlaşabilirsiniz. Haritada göster komutu açık pencerelerin kaplamadığı alana sığdırır. Yer yetmezse küçülen pencereleri görev çubuğundan geri açabilirsiniz.

## GeoJSON içe aktarma

Bir veya birden fazla `.geojson` ya da `.json` dosyasını haritaya bırakın. Telefonda veya masaüstünde üst çubuktaki yükleme simgesinden ya da **Kayıtlar → İçe aktar** üzerinden dosya seçebilirsiniz. Önce devam eden çizimi veya düzenlemeyi kaydedin ya da iptal edin.

- Tek geometri, Feature, FeatureCollection ve GeometryCollection içindeki LineString yolları okunur. MultiLineString parçaları ayrı çizgilere dönüşür.
- Varsayılan koordinat sırası boylam, enlemdir (WGS 84). Açıkça EPSG:3857 olarak belirtilen veriler de kabul edilir. İki boyutlu haritada yalnızca ilk iki koordinat ve `properties.name` ile `properties.number` tutulur. Ad yoksa dosya adı, numara yoksa boş bir numara kullanılır.
- Mevcut kayıtlar korunur. Eşleşen kayıtlar veya okunamayan öğeler bulunursa eklemeden önce özet gösterilir. Sunucu yapılandırıldığında göndermeden önce onay istenir. Sunucu aktarımı kesilirse onaylanan kayıtlar korunur.
- Tek seferde en çok 50 dosya, toplam 10 MB, 2.000 çizgi ve 150.000 nokta okunur. Tarayıcı kayıt kotası daha düşük olabilir.

## Kayıtlı bir çizgiyi değiştirme

Haritada bir çizgiyi seçip **Düzenle** düğmesine veya kayıt satırındaki kaleme basın. Pencereyi taşıyabilir, küçültebilir ve görev çubuğundan geri çağırabilirsiniz. Küçük ekranlarda ad ve numarayı değiştirmek için alt araç çubuğundaki kalemi kullanın.

- Bir noktayı sürükleyin. İki nokta arasına tıklayarak veya çizgiyi çekerek yeni bir nokta ekleyin.
- Kaldırmak istediğiniz noktayı seçip **Delete** tuşuna veya eksi simgesine basın. En az iki nokta kalmalıdır.
- Nokta işlemlerini **Ctrl+Z** ile geri alın, **Ctrl+Y** ile yineleyin. **Kaydet** veya **Ctrl+S** değişiklikleri uygular. **Vazgeç** taslağı atar.
- Çizginin tamamını silmek için koordinat penceresinde **Sil** düğmesine veya kayıt satırındaki çöp kutusuna basın. Silme işlemini çizgi adını ve numarasını kontrol ettikten sonra onaylayın.

Aynı tarayıcıdaki sekmeler kayıtları paylaşır. Web Locks destekli güvenli bağlantılarda eşzamanlı eklemeler sırayla yazılır. Kayıt alanı okunamazsa yeni çizgiler yalnızca o sekmede kalabilir. Sekmeyi kapatmadan önce GeoJSON olarak dışa aktarın.

Başka bir sekme aynı kaydı değiştirdiyse eski taslağın üzerine yazılması engellenir. Kayıt hatasında taslağı GeoJSON olarak indirebilirsiniz. Sunucu modunda istemci güncellemeden veya silmeden önce kaydı yeniden okur. Bu kontrol sunucudaki okuma ve yazma işlemlerini tek bir işlem hâline getirmez.

## Testler

Python, Playwright ve Chrome kuruluysa `python Tests/workspace.py` komutunu çalıştırın. GeoJSON dosya seçimi, sürükleyip bırakma ve dışa aktarılan dosyayı geri okuma testleri için `python Tests/geojson.py` kullanın. Düzenleme, silme ve çakışma testleri için `python Tests/revision.py` komutunu kullanın. Testler yerel HTTP sunucusu ile geçici tarayıcı profillerini kullanır ve harici istekleri engeller.

İsteğe bağlı sunucu için .NET 7 SDK ile `python Tests/api.py` komutunu çalıştırın. Test, API kaynaklarını geçici bir klasöre kopyalar ve yerel bir sunucuda boş klasörden başlatmayı, eşzamanlı eklemeyi, okumayı, güncellemeyi ve silmeyi sınar. Tarayıcı ile sunucuyu birlikte sınamak için `python Tests/api.py --browser` komutunu kullanın. JSON dosyasına yazma kilidi aynı sunucu sürecindeki istekleri kapsar.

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
