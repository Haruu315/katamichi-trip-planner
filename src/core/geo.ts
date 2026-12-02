import type { Place, Point, Road, RoadPolicy, Shop } from './models.js';
import { comparable } from './vehicles.js';

export const PREFECTURE_POINTS: Record<string, Point> = {
  北海道: [43.0642, 141.3469], 青森県: [40.8244, 140.7400], 岩手県: [39.7036, 141.1527],
  宮城県: [38.2688, 140.8721], 秋田県: [39.7186, 140.1024], 山形県: [38.2404, 140.3633],
  福島県: [37.7503, 140.4676], 茨城県: [36.3418, 140.4468], 栃木県: [36.5657, 139.8836],
  群馬県: [36.3912, 139.0609], 埼玉県: [35.8569, 139.6489], 千葉県: [35.6047, 140.1233],
  東京都: [35.6895, 139.6917], 神奈川県: [35.4478, 139.6425], 新潟県: [37.9026, 139.0236],
  富山県: [36.6953, 137.2113], 石川県: [36.5947, 136.6256], 福井県: [36.0652, 136.2216],
  山梨県: [35.6642, 138.5684], 長野県: [36.6513, 138.1810], 岐阜県: [35.3912, 136.7223],
  静岡県: [34.9769, 138.3831], 愛知県: [35.1802, 136.9066], 三重県: [34.7303, 136.5086],
  滋賀県: [35.0045, 135.8686], 京都府: [35.0212, 135.7556], 大阪府: [34.6863, 135.5200],
  兵庫県: [34.6913, 135.1830], 奈良県: [34.6851, 135.8327], 和歌山県: [34.2260, 135.1675],
  鳥取県: [35.5036, 134.2383], 島根県: [35.4723, 133.0505], 岡山県: [34.6618, 133.9344],
  広島県: [34.3966, 132.4596], 山口県: [34.1861, 131.4705], 徳島県: [34.0658, 134.5593],
  香川県: [34.3401, 134.0434], 愛媛県: [33.8416, 132.7657], 高知県: [33.5597, 133.5311],
  福岡県: [33.6064, 130.4183], 佐賀県: [33.2494, 130.2988], 長崎県: [32.7448, 129.8737],
  熊本県: [32.7898, 130.7417], 大分県: [33.2382, 131.6126], 宮崎県: [31.9111, 131.4239],
  鹿児島県: [31.5602, 130.5581], 沖縄県: [26.2124, 127.6809],
};

// Nationwide city/ward/station/airport gazetteer (no personal defaults)
export const CITY_POINTS: Record<string, Point> = {
  札幌市: [43.0618, 141.3545], 函館市: [41.7687, 140.7288], 旭川市: [43.7706, 142.3650],
  千歳市: [42.8209, 141.6509], 帯広市: [42.9239, 143.1961], 釧路市: [42.9849, 144.3814],
  青森市: [40.8244, 140.7400], 八戸市: [40.5123, 141.4884], 弘前市: [40.6031, 140.4640],
  三沢市: [40.6836, 141.3694], むつ市: [41.2928, 141.1835], 十和田市: [40.6128, 141.2067],
  盛岡市: [39.7020, 141.1545], 一関市: [38.9347, 141.1266], 二戸市: [40.2712, 141.3046],
  北上市: [39.2867, 141.1132], 奥州市: [39.1444, 141.1390], 花巻市: [39.3886, 141.1169],
  宮古市: [39.6414, 141.9572], 釜石市: [39.2756, 141.8856],
  仙台市: [38.2601, 140.8824], 大崎市: [38.5772, 140.9556], 栗原市: [38.7302, 141.0213],
  名取市: [38.1714, 140.8919], 石巻市: [38.4344, 141.3029], 白石市: [38.0025, 140.6199],
  秋田市: [39.7186, 140.1024], 横手市: [39.3112, 140.5533], 大仙市: [39.4530, 140.4760],
  山形市: [38.2487, 140.3275], 酒田市: [38.9144, 139.8365], 鶴岡市: [38.7272, 139.8267],
  米沢市: [37.9222, 140.1168], 新庄市: [38.7650, 140.3016], 天童市: [38.3619, 140.3786],
  南陽市: [38.0545, 140.1518], 赤湯: [38.0468, 140.1489], 寒河江市: [38.3806, 140.2756],
  東根市: [38.4313, 140.3911], 長井市: [38.1066, 140.0338],
  福島市: [37.7540, 140.4593], 郡山市: [37.3982, 140.3885], いわき市: [37.0504, 140.8877],
  会津若松市: [37.4947, 139.9298], 白河市: [37.1263, 140.2108], 須賀川市: [37.2870, 140.3724],
  水戸市: [36.3706, 140.4760], つくば市: [36.0835, 140.0764], 日立市: [36.5993, 140.6515],
  宇都宮市: [36.5590, 139.8984], 那須塩原市: [36.9617, 140.0462], 小山市: [36.3145, 139.8002],
  前橋市: [36.3895, 139.0634], 高崎市: [36.3229, 139.0033], 太田市: [36.2911, 139.3755],
  さいたま市: [35.9063, 139.6240], 川越市: [35.9251, 139.4858], 熊谷市: [36.1473, 139.3886],
  所沢市: [35.7995, 139.4689], 越谷市: [35.8911, 139.7909], 草加市: [35.8254, 139.8054],
  千葉市: [35.6131, 140.1133], 成田市: [35.7767, 140.3189], 船橋市: [35.6947, 139.9826],
  柏市: [35.8676, 139.9757], 木更津市: [35.3756, 139.9169], 浦安市: [35.6532, 139.9020],
  千代田区: [35.6812, 139.7671], 中央区: [35.6706, 139.7720], 港区: [35.6285, 139.7388],
  新宿区: [35.6896, 139.7006], 文京区: [35.7081, 139.7522], 台東区: [35.7141, 139.7774],
  墨田区: [35.7107, 139.8015], 江東区: [35.6728, 139.8174], 品川区: [35.6092, 139.7302],
  目黒区: [35.6414, 139.6982], 大田区: [35.5614, 139.7160], 世田谷区: [35.6466, 139.6532],
  渋谷区: [35.6580, 139.7016], 中野区: [35.7074, 139.6638], 杉並区: [35.6995, 139.6364],
  豊島区: [35.7295, 139.7109], 北区: [35.7528, 139.7335], 荒川区: [35.7361, 139.7834],
  板橋区: [35.7512, 139.7092], 練馬区: [35.7356, 139.6517], 足立区: [35.7750, 139.8045],
  葛飾区: [35.7435, 139.8472], 江戸川区: [35.7066, 139.8683],
  八王子市: [35.6556, 139.3389], 立川市: [35.6980, 139.4138], 町田市: [35.5422, 139.4450],
  府中市: [35.6690, 139.4777], 調布市: [35.6506, 139.5407], 武蔵野市: [35.7033, 139.5797],
  三鷹市: [35.6835, 139.5596], 西東京市: [35.7256, 139.5383], 多摩市: [35.6369, 139.4463],
  青梅市: [35.7880, 139.2758], 昭島市: [35.7056, 139.3536], 国分寺市: [35.7022, 139.4632],
  東村山市: [35.7547, 139.4686], 小平市: [35.7284, 139.4774], 東久留米市: [35.7580, 139.5297],
  清瀬市: [35.7859, 139.5266], 東大和市: [35.7455, 139.4264], 武蔵村山市: [35.7547, 139.3874],
  日野市: [35.6713, 139.3948], 小金井市: [35.6995, 139.5030], 国立市: [35.6840, 139.4414],
  福生市: [35.7385, 139.3270], 稲城市: [35.6380, 139.5044], 狛江市: [35.6345, 139.5787],
  横浜市: [35.4658, 139.6223], 川崎市: [35.5308, 139.7029], 相模原市: [35.5714, 139.3731],
  藤沢市: [35.3390, 139.4900], 小田原市: [35.2562, 139.1555], 横須賀市: [35.2814, 139.6722],
  平塚市: [35.3275, 139.3497], 厚木市: [35.4431, 139.3618], 鎌倉市: [35.3192, 139.5467],
  新潟市: [37.9120, 139.0618], 長岡市: [37.4463, 138.8513], 上越市: [37.1479, 138.2363],
  富山市: [36.7016, 137.2133], 高岡市: [36.7540, 137.0257],
  金沢市: [36.5781, 136.6481], 小松市: [36.4083, 136.4457],
  福井市: [36.0613, 136.2233], 敦賀市: [35.6451, 136.0554],
  甲府市: [35.6672, 138.5689], 富士吉田市: [35.4875, 138.8079],
  長野市: [36.6431, 138.1887], 松本市: [36.2309, 137.9643], 上田市: [36.3965, 138.2494],
  軽井沢町: [36.3426, 138.6350], 諏訪市: [36.0391, 138.1140], 飯田市: [35.5147, 137.8218],
  岐阜市: [35.4096, 136.7565], 高山市: [36.1408, 137.2513], 大垣市: [35.3672, 136.6177],
  静岡市: [34.9717, 138.3891], 浜松市: [34.7039, 137.7347], 沼津市: [35.1030, 138.8597],
  三島市: [35.1264, 138.9112], 熱海市: [35.1036, 139.0777], 富士市: [35.1613, 138.6762],
  掛川市: [34.7689, 138.0148], 磐田市: [34.7178, 137.8515], 御殿場市: [35.3087, 138.9347],
  伊東市: [34.9692, 139.0956], 焼津市: [34.8669, 138.3233], 藤枝市: [34.8673, 138.2546],
  名古屋市: [35.1709, 136.8815], 豊田市: [35.0824, 137.1561], 岡崎市: [34.9547, 137.1744],
  豊橋市: [34.7629, 137.3819], 一宮市: [35.3038, 136.8031], 常滑市: [34.8584, 136.8125],
  春日井市: [35.2475, 136.9723], 刈谷市: [34.9892, 137.0022], 安城市: [34.9589, 137.0803],
  津市: [34.7340, 136.5105], 四日市市: [34.9650, 136.6244], 伊勢市: [34.4912, 136.7097],
  大津市: [35.0038, 135.8647], 草津市: [35.0226, 135.9613], 米原市: [35.3144, 136.2899],
  京都市: [34.9858, 135.7588], 宇治市: [34.8842, 135.7997], 舞鶴市: [35.4748, 135.3859],
  福知山市: [35.2967, 135.1272], 亀岡市: [35.0136, 135.5734],
  大阪市: [34.7025, 135.4959], 堺市: [34.5733, 135.4830], 豊中市: [34.7813, 135.4697],
  吹田市: [34.7595, 135.5169], 高槻市: [34.8482, 135.6173], 枚方市: [34.8144, 135.6505],
  東大阪市: [34.6793, 135.6008], 泉佐野市: [34.4086, 135.3168], 茨木市: [34.8164, 135.5683],
  神戸市: [34.6901, 135.1956], 姫路市: [34.8273, 134.6906], 西宮市: [34.7376, 135.3414],
  尼崎市: [34.7336, 135.4063], 明石市: [34.6490, 134.9927],
  奈良市: [34.6812, 135.8195], 橿原市: [34.5091, 135.7929],
  和歌山市: [34.2328, 135.1917], 白浜町: [33.6808, 135.3444],
  鳥取市: [35.4938, 134.2261], 米子市: [35.4233, 133.3371],
  松江市: [35.4642, 133.0637], 出雲市: [35.3608, 132.7568],
  岡山市: [34.6664, 133.9185], 倉敷市: [34.6019, 133.7656],
  広島市: [34.3977, 132.4754], 福山市: [34.4892, 133.3612], 呉市: [34.2493, 132.5658],
  尾道市: [34.4089, 133.2050], 三原市: [34.4004, 133.0796], 東広島市: [34.4264, 132.7433],
  山口市: [34.0933, 131.3972], 下関市: [33.9504, 130.9222], 岩国市: [34.1672, 132.2202],
  徳島市: [34.0746, 134.5515], 高松市: [34.3507, 134.0465], 松山市: [33.8392, 132.7514],
  高知市: [33.5668, 133.5435],
  福岡市: [33.5902, 130.4207], 北九州市: [33.8867, 130.8825], 久留米市: [33.3198, 130.5015],
  佐賀市: [33.2644, 130.2974], 鳥栖市: [33.3733, 130.5197], 唐津市: [33.4465, 129.9690],
  長崎市: [32.7525, 129.8703], 佐世保市: [33.1640, 129.7259], 大村市: [32.9056, 129.9589],
  熊本市: [32.7904, 130.6889], 八代市: [32.5076, 130.6016],
  大分市: [33.2328, 131.6067], 別府市: [33.2794, 131.5003],
  宮崎市: [31.9158, 131.4321], 都城市: [31.7196, 131.0616],
  鹿児島市: [31.5838, 130.5413], 霧島市: [31.7408, 130.7634],
  那覇市: [26.2124, 127.6809],
};

export const MAJOR_PLACES: Place[] = [
  // Major stations & airports nationwide (neutral nationwide directory)
  { id: 'st-tokyo', name: '東京駅', subtitle: '東京都 千代田区', kind: 'station', point: [35.6812, 139.7671] },
  { id: 'st-shinjuku', name: '新宿駅', subtitle: '東京都 新宿区', kind: 'station', point: [35.6896, 139.7006] },
  { id: 'st-shibuya', name: '渋谷駅', subtitle: '東京都 渋谷区', kind: 'station', point: [35.6580, 139.7016] },
  { id: 'st-ikebukuro', name: '池袋駅', subtitle: '東京都 豊島区', kind: 'station', point: [35.7295, 139.7109] },
  { id: 'st-ueno', name: '上野駅', subtitle: '東京都 台東区', kind: 'station', point: [35.7141, 139.7774] },
  { id: 'st-shinagawa', name: '品川駅', subtitle: '東京都 港区', kind: 'station', point: [35.6285, 139.7388] },
  { id: 'st-kitasenju', name: '北千住駅', subtitle: '東京都 足立区', kind: 'station', point: [35.7497, 139.8049] },
  { id: 'st-tachikawa', name: '立川駅', subtitle: '東京都 立川市', kind: 'station', point: [35.6980, 139.4138] },
  { id: 'st-hachioji', name: '八王子駅', subtitle: '東京都 八王子市', kind: 'station', point: [35.6556, 139.3389] },
  { id: 'st-machida', name: '町田駅', subtitle: '東京都 町田市', kind: 'station', point: [35.5422, 139.4450] },
  { id: 'st-haneda', name: '羽田空港', subtitle: '東京都 大田区', kind: 'station', point: [35.5494, 139.7798] },
  { id: 'st-narita', name: '成田空港', subtitle: '千葉県 成田市', kind: 'station', point: [35.7720, 140.3929] },
  { id: 'st-yokohama', name: '横浜駅', subtitle: '神奈川県 横浜市', kind: 'station', point: [35.4658, 139.6223] },
  { id: 'st-shinyokohama', name: '新横浜駅', subtitle: '神奈川県 横浜市', kind: 'station', point: [35.5074, 139.6176] },
  { id: 'st-kawasaki', name: '川崎駅', subtitle: '神奈川県 川崎市', kind: 'station', point: [35.5314, 139.6969] },
  { id: 'st-omiya', name: '大宮駅', subtitle: '埼玉県 さいたま市', kind: 'station', point: [35.9063, 139.6240] },
  { id: 'st-chiba', name: '千葉駅', subtitle: '千葉県 千葉市', kind: 'station', point: [35.6131, 140.1133] },
  { id: 'st-sapporo', name: '札幌駅', subtitle: '北海道 札幌市', kind: 'station', point: [43.0687, 141.3508] },
  { id: 'st-cts', name: '新千歳空港', subtitle: '北海道 千歳市', kind: 'station', point: [42.7752, 141.6923] },
  { id: 'st-hakodate', name: '函館駅', subtitle: '北海道 函館市', kind: 'station', point: [41.7737, 140.7264] },
  { id: 'st-aomori', name: '青森駅', subtitle: '青森県 青森市', kind: 'station', point: [40.8290, 140.7347] },
  { id: 'st-shinaomori', name: '新青森駅', subtitle: '青森県 青森市', kind: 'station', point: [40.8275, 140.6934] },
  { id: 'st-hachinohe', name: '八戸駅', subtitle: '青森県 八戸市', kind: 'station', point: [40.5090, 141.4310] },
  { id: 'st-morioka', name: '盛岡駅', subtitle: '岩手県 盛岡市', kind: 'station', point: [39.7016, 141.1362] },
  { id: 'st-ichinoseki', name: '一ノ関駅', subtitle: '岩手県 一関市', kind: 'station', point: [38.9267, 141.1384] },
  { id: 'st-sendai', name: '仙台駅', subtitle: '宮城県 仙台市', kind: 'station', point: [38.2601, 140.8824] },
  { id: 'st-akita', name: '秋田駅', subtitle: '秋田県 秋田市', kind: 'station', point: [39.7170, 140.1297] },
  { id: 'st-yamagata', name: '山形駅', subtitle: '山形県 山形市', kind: 'station', point: [38.2487, 140.3275] },
  { id: 'st-fukushima', name: '福島駅', subtitle: '福島県 福島市', kind: 'station', point: [37.7540, 140.4593] },
  { id: 'st-koriyama', name: '郡山駅', subtitle: '福島県 郡山市', kind: 'station', point: [37.3982, 140.3885] },
  { id: 'st-niigata', name: '新潟駅', subtitle: '新潟県 新潟市', kind: 'station', point: [37.9120, 139.0618] },
  { id: 'st-kanazawa', name: '金沢駅', subtitle: '石川県 金沢市', kind: 'station', point: [36.5781, 136.6481] },
  { id: 'st-nagano', name: '長野駅', subtitle: '長野県 長野市', kind: 'station', point: [36.6431, 138.1887] },
  { id: 'st-matsumoto', name: '松本駅', subtitle: '長野県 松本市', kind: 'station', point: [36.2309, 137.9643] },
  { id: 'st-shizuoka', name: '静岡駅', subtitle: '静岡県 静岡市', kind: 'station', point: [34.9717, 138.3891] },
  { id: 'st-hamamatsu', name: '浜松駅', subtitle: '静岡県 浜松市', kind: 'station', point: [34.7039, 137.7347] },
  { id: 'st-mishima', name: '三島駅', subtitle: '静岡県 三島市', kind: 'station', point: [35.1264, 138.9112] },
  { id: 'st-nagoya', name: '名古屋駅', subtitle: '愛知県 名古屋市', kind: 'station', point: [35.1709, 136.8815] },
  { id: 'st-ngo', name: '中部国際空港', subtitle: '愛知県 常滑市', kind: 'station', point: [34.8584, 136.8125] },
  { id: 'st-kyoto', name: '京都駅', subtitle: '京都府 京都市', kind: 'station', point: [34.9858, 135.7588] },
  { id: 'st-osaka', name: '大阪駅', subtitle: '大阪府 大阪市', kind: 'station', point: [34.7025, 135.4959] },
  { id: 'st-shinosaka', name: '新大阪駅', subtitle: '大阪府 大阪市', kind: 'station', point: [34.7335, 135.5003] },
  { id: 'st-namba', name: '難波駅', subtitle: '大阪府 大阪市', kind: 'station', point: [34.6664, 135.5008] },
  { id: 'st-kix', name: '関西国際空港', subtitle: '大阪府 泉佐野市', kind: 'station', point: [34.4347, 135.2440] },
  { id: 'st-itm', name: '伊丹空港', subtitle: '大阪府 豊中市', kind: 'station', point: [34.7855, 135.4382] },
  { id: 'st-sannomiya', name: '三ノ宮駅', subtitle: '兵庫県 神戸市', kind: 'station', point: [34.6947, 135.1955] },
  { id: 'st-okayama', name: '岡山駅', subtitle: '岡山県 岡山市', kind: 'station', point: [34.6664, 133.9185] },
  { id: 'st-hiroshima', name: '広島駅', subtitle: '広島県 広島市', kind: 'station', point: [34.3977, 132.4754] },
  { id: 'st-takamatsu', name: '高松駅', subtitle: '香川県 高松市', kind: 'station', point: [34.3507, 134.0465] },
  { id: 'st-matsuyama', name: '松山駅', subtitle: '愛媛県 松山市', kind: 'station', point: [33.8402, 132.7514] },
  { id: 'st-hakata', name: '博多駅', subtitle: '福岡県 福岡市', kind: 'station', point: [33.5897, 130.4207] },
  { id: 'st-fuk', name: '福岡空港', subtitle: '福岡県 福岡市', kind: 'station', point: [33.5859, 130.4507] },
  { id: 'st-kokura', name: '小倉駅', subtitle: '福岡県 北九州市', kind: 'station', point: [33.8867, 130.8825] },
  { id: 'st-kumamoto', name: '熊本駅', subtitle: '熊本県 熊本市', kind: 'station', point: [32.7904, 130.6889] },
  { id: 'st-nagasaki', name: '長崎駅', subtitle: '長崎県 長崎市', kind: 'station', point: [32.7525, 129.8703] },
  { id: 'st-oita', name: '大分駅', subtitle: '大分県 大分市', kind: 'station', point: [33.2328, 131.6067] },
  { id: 'st-miyazaki', name: '宮崎駅', subtitle: '宮崎県 宮崎市', kind: 'station', point: [31.9158, 131.4321] },
  { id: 'st-kagoshima', name: '鹿児島中央駅', subtitle: '鹿児島県 鹿児島市', kind: 'station', point: [31.5838, 130.5413] },
  { id: 'st-naha', name: '那覇空港', subtitle: '沖縄県 那覇市', kind: 'station', point: [26.2048, 127.6458] },
  // Add all 47 prefectures as searchable places
  ...Object.entries(PREFECTURE_POINTS).map(([pref, point]) => ({
    id: `pref-${pref}`,
    name: pref,
    subtitle: '都道府県',
    kind: 'prefecture' as const,
    point,
  })),
  // Add major cities
  ...Object.entries(CITY_POINTS).map(([city, point]) => ({
    id: `city-${city}`,
    name: city,
    subtitle: '市区町村',
    kind: 'city' as const,
    point,
  })),
];

export function haversineKm(a: Point, b: Point): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function shopPoint(shop: Shop | Place): Point | null {
  if ('point' in shop && shop.point) return shop.point;
  if ('approximate' in shop && shop.approximate) return shop.approximate;
  return null;
}

export function inferApproximatePoint(shop: {
  name?: string | null;
  prefecture?: string | null;
  city?: string | null;
  address?: string | null;
}): Point | null {
  const prefPt = shop.prefecture ? (PREFECTURE_POINTS[shop.prefecture] ?? null) : null;
  const maxPrefRadius = shop.prefecture === '北海道' || shop.prefecture === '沖縄県' ? 350 : 140;
  const fitsPref = (pt: Point) => !prefPt || haversineKm(prefPt, pt) <= maxPrefRadius;

  // 1. Exact city match first
  if (shop.city) {
    const cleanCity = shop.city.replace(/^.+?[都道府県]/, '');
    const exact = CITY_POINTS[shop.city] ?? CITY_POINTS[cleanCity];
    if (exact && fitsPref(exact)) return exact;
  }

  // 2. Match major station/airport names directly in shop name (within same prefecture)
  for (const p of MAJOR_PLACES) {
    if (p.kind === 'station' && p.point && fitsPref(p.point)) {
      const stem = p.name.replace(/駅$/, '');
      if (stem.length >= 2 && (shop.name ?? '').includes(stem)) {
        return p.point;
      }
    }
  }

  // 3. Match full city/ward names in address or shop name (never stripping 市 to avoid 柏/柏井町 or 京都/東京都 collisions)
  const hay = `${shop.address ?? ''} ${shop.city ?? ''} ${shop.name ?? ''}`;
  for (const [city, pt] of Object.entries(CITY_POINTS)) {
    if (hay.includes(city) && fitsPref(pt)) {
      return pt;
    }
  }

  // 4. Prefecture centroid
  if (prefPt) return prefPt;
  const fullHay = `${hay} ${shop.prefecture ?? ''}`;
  for (const [pref, pt] of Object.entries(PREFECTURE_POINTS)) {
    if (fullHay.includes(pref)) {
      return pt;
    }
  }
  return null;
}

export function estimateRoad(a: Point, b: Point, policy: RoadPolicy = 'express'): Road {
  const straightKm = haversineKm(a, b);
  // Road distance detour factor over straight line in Japan (~1.25–1.35)
  const detour = policy === 'local' ? 1.32 : policy === 'mixed' ? 1.28 : 1.25;
  const km = Math.max(1, Math.round(straightKm * detour * 10) / 10);
  // Realistic average driving speeds (km/h)
  const speed =
    policy === 'express'
      ? km > 60 ? 68 : km > 20 ? 45 : 28
      : policy === 'mixed'
        ? km > 60 ? 52 : km > 20 ? 38 : 26
        : km > 40 ? 38 : 25;
  const minutes = Math.max(8, Math.round((km / speed) * 60));
  return { km, minutes, source: 'estimate' };
}

const stripPlaceSuffix = (s: string) =>
  s === '京都' ? s : s.replace(/(?:駅|市|区|府|県|都)$/, '');

export function resolvePlace(query: string, shops: Shop[] = [], customPoint?: Point | null): Place | null {
  const trimmed = query.trim();
  if (!trimmed) {
    if (customPoint) {
      return { id: 'current-location', name: '現在地', subtitle: `${customPoint[0].toFixed(3)}, ${customPoint[1].toFixed(3)}`, kind: 'location', point: customPoint };
    }
    return null;
  }
  if ((trimmed === '現在地' || trimmed.startsWith('現在地')) && customPoint) {
    return { id: 'current-location', name: '現在地', subtitle: `${customPoint[0].toFixed(3)}, ${customPoint[1].toFixed(3)}`, kind: 'location', point: customPoint };
  }
  const target = comparable(trimmed);
  const targetNoSuffix = comparable(stripPlaceSuffix(trimmed));
  const sanitize = (s: string) => (target === '京都' || targetNoSuffix === '京都' ? comparable(s).replace(/東京都/g, '') : comparable(s));

  // Exact match on MAJOR_PLACES
  for (const p of MAJOR_PLACES) {
    const n = comparable(p.name);
    if (n === target || comparable(stripPlaceSuffix(p.name)) === targetNoSuffix) {
      return p;
    }
  }
  // Shop match
  for (const s of shops) {
    if (sanitize(s.name).includes(target) || sanitize(`${s.company}${s.name}`).includes(target)) {
      return {
        id: s.id,
        name: s.name,
        subtitle: [s.prefecture, s.city].filter(Boolean).join(' ') || s.company,
        kind: 'shop',
        point: shopPoint(s),
      };
    }
  }
  // Partial match on MAJOR_PLACES
  const partial = MAJOR_PLACES.find(p => sanitize(p.name).includes(target) || sanitize(p.subtitle).includes(target));
  if (partial) return partial;

  // Fallback with approximate point if prefecture/city name appears inside query
  const approx = inferApproximatePoint({ name: trimmed, address: trimmed });
  if (approx) {
    return { id: `custom-${target}`, name: trimmed, subtitle: '概算位置（市区町村・都道府県基準）', kind: 'location', point: approx };
  }
  return { id: `unresolved-${target}`, name: trimmed, subtitle: '座標未特定', kind: 'location', point: null };
}

export function searchPlaces(query: string, shops: Shop[] = [], limit = 12): Place[] {
  const q = comparable(query.trim());
  const shopPlaces: Place[] = shops.slice(0, 400).map(s => ({
    id: s.id,
    name: s.name,
    subtitle: `${s.company} ${[s.prefecture, s.city].filter(Boolean).join(' ')}`.trim(),
    kind: 'shop',
    point: shopPoint(s),
  }));
  const all = [...MAJOR_PLACES, ...shopPlaces];
  if (!q) return MAJOR_PLACES.slice(0, limit);
  const scored: { place: Place; score: number }[] = [];
  const seen = new Set<string>();
  for (const p of all) {
    const key = `${p.kind}:${p.name}`;
    if (seen.has(key)) continue;
    const n = comparable(p.name);
    const sub = comparable(p.subtitle);
    let score = 0;
    if (n === q) score = 100;
    else if (n.startsWith(q)) score = 80;
    else if (n.includes(q)) score = 60;
    else if (sub.includes(q)) score = 35;
    if (score > 0) {
      if (p.kind === 'station') score += 8;
      if (p.kind === 'prefecture') score += 4;
      seen.add(key);
      scored.push({ place: p, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name, 'ja'));
  return scored.slice(0, limit).map(s => s.place);
}

export function googleMapsTransitUrl(fromLabel: string, toLabel: string): string {
  const params = new URLSearchParams({
    api: '1',
    origin: fromLabel,
    destination: toLabel,
    travelmode: 'transit',
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function googleMapsDrivingUrl(fromLabel: string, toLabel: string): string {
  const params = new URLSearchParams({
    api: '1',
    origin: fromLabel,
    destination: toLabel,
    travelmode: 'driving',
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
