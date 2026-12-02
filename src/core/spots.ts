import type { Point, RoadPolicy, SightseeingSpot } from './models.js';
import { estimateRoad, haversineKm } from './geo.js';

// Verified, real Japanese scenic/tourism locations with honest operational/winter cautions
export const SIGHTSEEING_SPOTS: SightseeingSpot[] = [
  {
    id: 'spot-achi',
    name: '阿智村・ヘブンスそのはら周辺',
    prefecture: '長野県',
    city: '阿智村',
    category: 'starry',
    categoryLabel: '星空スポット',
    point: [35.4241, 137.6731],
    description: '環境省の全国星空継続観察で知られる星空エリア。夜間の山道運転となるため余裕ある行程が必要。',
    stayMinutes: 90,
    cautions: ['ゴンドラ等の営業期間・開催日は事前確認が必要', '冬季は積雪・路面凍結のため冬タイヤ必須'],
    winterCaution: true,
    feeNote: '周辺展望エリア無料（ロープウェイ利用時は別途料金）',
  },
  {
    id: 'spot-nobeyama',
    name: '野辺山高原（JR最高地点周辺）',
    prefecture: '長野県',
    city: '南牧村',
    category: 'starry',
    categoryLabel: '星空・高原',
    point: [35.9488, 138.4744],
    description: '標高約1,350mの高原エリア。八ヶ岳の展望と星空観察で人気。',
    stayMinutes: 60,
    cautions: ['夜間は非常に冷え込む', '11月〜4月は積雪・凍結の恐れがあり冬タイヤが必要'],
    winterCaution: true,
    feeNote: '無料（駐車スペースあり）',
  },
  {
    id: 'spot-oirase',
    name: '奥入瀬渓流・十和田湖',
    prefecture: '青森県',
    city: '十和田市',
    category: 'lake',
    categoryLabel: '湖・渓流',
    point: [40.5376, 140.9553],
    description: 'ブナ林の中を走る渓流沿いのドライブルートとカルデラ湖。',
    stayMinutes: 90,
    cautions: ['秋のマイカー規制期間や冬季通行止めに注意', '冬季は積雪・凍結のため冬タイヤ必須'],
    winterCaution: true,
    feeNote: '散策無料（一部駐車場有料）',
  },
  {
    id: 'spot-matsushima',
    name: '松島（西行戻しの松公園・海岸）',
    prefecture: '宮城県',
    city: '松島町',
    category: 'coast',
    categoryLabel: '海岸・展望台',
    point: [38.3712, 141.0598],
    description: '日本三景のひとつ。仙台市内から車で約45分とアクセスしやすい海辺の景勝地。',
    stayMinutes: 75,
    cautions: ['週末は周辺道路・駐車場が混雑しやすい'],
    winterCaution: false,
    feeNote: '展望公園は無料（周辺駐車場は有料エリアあり）',
  },
  {
    id: 'spot-zao',
    name: '蔵王エコーライン・御釜',
    prefecture: '宮城県',
    city: '蔵王町',
    category: 'mountain',
    categoryLabel: '山岳道路',
    point: [38.1286, 140.4494],
    description: '宮城と山形を結ぶ山岳ドライブウェイ。火口湖の御釜を望む。',
    stayMinutes: 75,
    cautions: ['11月上旬〜4月下旬は冬季通行止め', '天候急変・濃霧に注意'],
    winterCaution: true,
    feeNote: 'エコーライン無料（蔵王ハイラインは有料）',
  },
  {
    id: 'spot-bandai',
    name: '磐梯吾妻スカイライン・五色沼',
    prefecture: '福島県',
    city: '北塩原村',
    category: 'highland',
    categoryLabel: '高原・山岳道路',
    point: [37.6512, 140.0882],
    description: '裏磐梯の湖沼群と火山地形を巡る絶景ルート。',
    stayMinutes: 90,
    cautions: ['スカイラインは11月中旬〜4月上旬に冬季閉鎖', '火山性ガス発生時は一部停車禁止'],
    winterCaution: true,
    feeNote: '無料',
  },
  {
    id: 'spot-chokai',
    name: '鳥海ブルーライン・酒田港',
    prefecture: '山形県',
    city: '酒田市',
    category: 'coast',
    categoryLabel: '海岸・グルメ',
    point: [38.9228, 139.8261],
    description: '日本海の夕日と港の海鮮グルメ、晴天時は鳥海山を望む庄内エリア。',
    stayMinutes: 60,
    cautions: ['鳥海ブルーラインは冬季通行止めあり', '市場の営業時間は事前確認が必要'],
    winterCaution: true,
    feeNote: '無料（飲食費別途）',
  },
  {
    id: 'spot-hakone',
    name: '箱根ターンパイク・芦ノ湖',
    prefecture: '神奈川県',
    city: '箱根町',
    category: 'lake',
    categoryLabel: '湖・温泉',
    point: [35.2036, 139.0255],
    description: '富士山を望む定番ドライブルートと日帰り温泉エリア。',
    stayMinutes: 90,
    cautions: ['冬季は降雪・路面凍結でチェーン・冬タイヤ規制が入る場合あり', '休日は渋滞しやすい'],
    winterCaution: true,
    feeNote: '湖畔散策無料（有料道路・温泉入浴は別途）',
  },
  {
    id: 'spot-miho',
    name: '三保松原',
    prefecture: '静岡県',
    city: '静岡市',
    category: 'coast',
    categoryLabel: '海岸・絶景',
    point: [34.9949, 138.5231],
    description: '松林と駿河湾越しに富士山を望む世界遺産構成資産。東名ルート上の立ち寄りに好適。',
    stayMinutes: 50,
    cautions: ['富士山の眺望は天候・時間帯に左右される'],
    winterCaution: false,
    feeNote: '無料',
  },
  {
    id: 'spot-hamanako',
    name: '浜名湖・舘山寺エリア',
    prefecture: '静岡県',
    city: '浜松市',
    category: 'lake',
    categoryLabel: '湖・グルメ',
    point: [34.7697, 137.6152],
    description: '東京〜名古屋間の中継地として立ち寄りやすい湖畔とご当地うなぎ・餃子エリア。',
    stayMinutes: 60,
    cautions: ['飲食店の定休日・売り切れ時間に注意'],
    winterCaution: false,
    feeNote: '湖畔散策無料（飲食・駐車場は別途）',
  },
  {
    id: 'spot-biwako',
    name: '琵琶湖（大津港・メタセコイア並木方面）',
    prefecture: '滋賀県',
    city: '大津市',
    category: 'lake',
    categoryLabel: '湖・展望台',
    point: [35.0124, 135.8669],
    description: '京都・名古屋間の移動途中に立ち寄りやすい日本最大の湖。',
    stayMinutes: 50,
    cautions: ['湖北エリアまで北上する場合は所要時間が大きく増える'],
    winterCaution: false,
    feeNote: '湖畔公園無料',
  },
  {
    id: 'spot-arashiyama',
    name: '嵐山・渡月橋周辺',
    prefecture: '京都府',
    city: '京都市',
    category: 'shrine',
    categoryLabel: '神社仏閣・景勝地',
    point: [35.0129, 135.6777],
    description: '桂川と竹林の小径で知られる京都西部の景勝地。早朝訪問が快適。',
    stayMinutes: 90,
    cautions: ['日中は周辺道路が大変混雑し駐車場料金も高くなりやすい'],
    winterCaution: false,
    feeNote: '散策無料（駐車場・拝観料別途）',
  },
  {
    id: 'spot-shimanami',
    name: 'しまなみ海道（尾道・亀老山展望公園）',
    prefecture: '広島県',
    city: '尾道市',
    category: 'viewpoint',
    categoryLabel: '展望台・海岸',
    point: [34.4089, 133.2050],
    description: '瀬戸内海の多島美を望む海道ドライブと尾道ラーメンなどのご当地グルメ。',
    stayMinutes: 90,
    cautions: ['本四高速の通行料金が別途発生する'],
    winterCaution: false,
    feeNote: '展望公園無料（橋の通行料別途）',
  },
  {
    id: 'spot-aso',
    name: '阿蘇・大観峰',
    prefecture: '熊本県',
    city: '阿蘇市',
    category: 'highland',
    categoryLabel: '高原・展望台',
    point: [32.9901, 131.0772],
    description: '阿蘇カルデラと五岳を一望する九州屈指のドライブ展望所。',
    stayMinutes: 60,
    cautions: ['冬季は路面凍結・積雪の可能性あり', '濃霧時は視界不良に注意'],
    winterCaution: true,
    feeNote: '無料',
  },
  {
    id: 'spot-beppu',
    name: '別府温泉（鉄輪・明礬エリア）',
    prefecture: '大分県',
    city: '別府市',
    category: 'onsen',
    categoryLabel: '温泉',
    point: [33.3143, 131.4748],
    description: '湯けむりが立ち上る温泉街。共同浴場や立ち寄り湯が点在。',
    stayMinutes: 90,
    cautions: ['施設の営業時間・定休日は現地確認が必要'],
    winterCaution: false,
    feeNote: '立ち寄り湯は数百円〜',
  },
  {
    id: 'spot-michinoeki-kawaba',
    name: '道の駅 川場田園プラザ周辺',
    prefecture: '群馬県',
    city: '川場村',
    category: 'michinoeki',
    categoryLabel: '道の駅・グルメ',
    point: [36.6836, 139.1072],
    description: '関越道沼田IC近くの広大な道の駅。地元食材や休憩スポットとして人気。',
    stayMinutes: 60,
    cautions: ['冬季はスタッドレスタイヤ推奨', '週末は駐車場混雑あり'],
    winterCaution: true,
    feeNote: '入場・駐車無料',
  },
];

export type SpotDetour = {
  spot: SightseeingSpot;
  extraKm: number;
  extraMinutes: number;
  totalVisitMinutes: number;
  extraFuelYen: number;
};

export function findSpotsAlongRoute(
  points: Point[],
  policy: RoadPolicy,
  fuelPrice: number,
  kmPerL: number,
  maxDetourKm = 65,
): SpotDetour[] {
  if (points.length < 2) return [];
  const results: SpotDetour[] = [];
  for (const spot of SIGHTSEEING_SPOTS) {
    let bestExtraKm = Infinity;
    let bestExtraMinutes = Infinity;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const direct = estimateRoad(a, b, policy);
      const leg1 = estimateRoad(a, spot.point, policy);
      const leg2 = estimateRoad(spot.point, b, policy);
      const extraKm = Math.max(0, Math.round((leg1.km + leg2.km - direct.km) * 10) / 10);
      const extraMinutes = Math.max(0, leg1.minutes + leg2.minutes - direct.minutes);
      // Also check near endpoint
      const distEndpoint = Math.min(haversineKm(a, spot.point), haversineKm(b, spot.point));
      if (extraKm < bestExtraKm && (extraKm <= maxDetourKm || distEndpoint <= 35)) {
        bestExtraKm = extraKm;
        bestExtraMinutes = extraMinutes;
      }
    }
    if (bestExtraKm <= maxDetourKm) {
      const extraFuelYen = kmPerL > 0 ? Math.round((bestExtraKm / kmPerL) * fuelPrice) : 0;
      results.push({
        spot,
        extraKm: bestExtraKm,
        extraMinutes: bestExtraMinutes,
        totalVisitMinutes: bestExtraMinutes + spot.stayMinutes,
        extraFuelYen,
      });
    }
  }
  results.sort((a, b) => a.extraKm - b.extraKm);
  return results.slice(0, 8);
}
