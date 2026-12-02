import type { Listing } from './models.js';

const cars = [
  ['crown-crossover','crown','クラウン クロスオーバー','セダン', 'クラウンクロスオーバー|CROWNCROSSOVER', 18.0],
  ['crown-sport','crown','クラウン スポーツ','SUV','クラウンスポーツ|CROWNSPORT', 17.5],
  ['crown-estate','crown','クラウン エステート','ステーションワゴン','クラウンエステート|CROWNESTATE', 17.0],
  ['crown-sedan','crown','クラウン セダン','セダン','クラウンセダン|CROWNSEDAN', 15.5],
  ['crown-legacy','crown','旧型クラウン','セダン','クラウン(?:アスリート|ロイヤル|マジェスタ)|CROWN(?:ATHLETE|ROYAL|MAJESTA)', 13.0],
  ['crown','crown','クラウン','セダン','クラウン|CROWN', 15.0],
  ['yaris-cross','yaris-family','ヤリス クロス','SUV','ヤリスクロス|YARISCROSS', 21.0],
  ['gr-yaris','yaris-family','GRヤリス','スポーツカー','GRヤリス|GRYARIS', 12.0],
  ['yaris','yaris-family','ヤリス','コンパクトカー','ヤリス|YARIS', 21.5],
  ['corolla-cross','corolla-family','カローラ クロス','SUV','カローラクロス|COROLLACROSS', 19.5],
  ['corolla-touring','corolla-family','カローラ ツーリング','ステーションワゴン','カローラツーリング|COROLLATOURING', 21.0],
  ['corolla-sport','corolla-family','カローラ スポーツ','コンパクトカー','カローラスポーツ|COROLLASPORT', 21.0],
  ['corolla-fielder','corolla-family','カローラ フィールダー','ステーションワゴン','(?:カローラ)?フィールダー|(?:COROLLA)?FIELDER', 19.5],
  ['corolla-axio','corolla-family','カローラ アクシオ','セダン','(?:カローラ)?アクシオ|(?:COROLLA)?AXIO', 19.5],
  ['corolla','corolla-family','カローラ','セダン','カローラ|COROLLA', 20.5],
  ['alphard','alphard','アルファード','ミニバン','アルファード|ALPHARD', 11.5],
  ['vellfire','vellfire','ヴェルファイア','ミニバン','ヴェルファイア|VELLFIRE', 11.5],
  ['aqua','aqua','アクア','コンパクトカー','アクア|AQUA', 26.0],
  ['sienta','sienta','シエンタ','ミニバン','シエンタ|SIENTA', 19.0],
  ['prius-alpha','prius-family','プリウスα','ステーションワゴン','プリウス(?:α|アルファ)|PRIUS(?:A|ALPHA)', 20.0],
  ['prius','prius-family','プリウス','セダン','プリウス|PRIUS', 24.0],
  ['roomy','roomy','ルーミー','コンパクトカー','ルーミー|ROOMY', 16.0],
  ['noah','noah','ノア','ミニバン','ノア|NOAH', 15.0],
  ['voxy','voxy','ヴォクシー','ミニバン','ヴォクシー|VOXY', 15.0],
  ['esquire','esquire','エスクァイア','ミニバン','エスクァイア|ESQUIRE', 15.0],
  ['probox','probox','プロボックス','商用車','プロボックス|PROBOX', 17.5],
  ['townace','townace','タウンエース','商用車','タウンエース|TOWNACE', 11.0],
  ['hiace','hiace','ハイエース','商用車','ハイエース|HIACE', 10.0],
  ['dyna','dyna','ダイナ','商用車','ダイナ|DYNA', 9.0],
  ['rav4','rav4','RAV4','SUV','RAV4', 16.5],
  ['harrier','harrier','ハリアー','SUV','ハリアー|HARRIER', 16.5],
  ['raize','raize','ライズ','SUV','ライズ|RAIZE', 19.0],
  ['tank','tank','タンク','コンパクトカー','タンク|TANK', 16.0],
  ['vitz','vitz','ヴィッツ','コンパクトカー','ヴィッツ|VITZ', 17.0],
  ['passo','passo','パッソ','コンパクトカー','パッソ|PASSO', 18.0],
  ['mira-es','mira-es','ミライース','コンパクトカー','ミライース|MIRAES', 22.0],
  ['camry','camry','カムリ','セダン','カムリ|CAMRY', 20.0],
  ['bz4x','bz4x','bZ4X','SUV','BZ4X', 0],
  ['gr86','gr86','GR86','スポーツカー','GR86', 11.5],
] as const;
export const models = cars.map(([id, series, label, body, , estKmPerL]) => ({id, series, label, body, estKmPerL}));
export const seriesOptions = [
  ['crown','クラウンシリーズ'], ['yaris-family','ヤリスシリーズ'],
  ['corolla-family','カローラシリーズ'], ['prius-family','プリウスシリーズ'],
] as const;
export const bodyOptions = ['セダン', 'SUV', 'ミニバン', 'コンパクトカー', 'ステーションワゴン', 'スポーツカー', '商用車', '高級車'] as const;
const aliases = cars.map(([id, series, label, body, pattern, estKmPerL]) => ({id, series, label, body, estKmPerL, match: new RegExp('^(?:' + pattern + ')', 'i')}));
const normalized = (value: string) => value.normalize('NFKC').toUpperCase().replace(/[\s・\-_]/g,'');
export const comparable = (value: string) => value.normalize('NFKC').replace(/[\s・‐–−]/g,'').toLowerCase();
export function normalizeVehicle(rawName: string) {
  const model = aliases.find(entry => entry.match.test(normalized(rawName)));
  if (!model) return { vehicle: 'unknown', series: 'unknown', label: rawName, body: null, luxury: false };
  return { vehicle: model.id, series: model.series, label: model.label, body: model.body,
    luxury: model.series === 'crown' || ['alphard','vellfire'].includes(model.id) };
}
export function estimatedEfficiency(vehicle: string, power: 'HEV' | 'gasoline' | 'EV' | null): number | null {
  if (power === 'EV' || vehicle === 'bz4x') return null;
  const entry = aliases.find(e => e.id === vehicle);
  if (!entry || entry.estKmPerL <= 0) return 15.0;
  if (power === 'HEV') return Math.round(Math.min(28, entry.estKmPerL * 1.18) * 10) / 10;
  if (power === 'gasoline') return Math.round(Math.max(9, entry.estKmPerL * 0.88) * 10) / 10;
  return entry.estKmPerL;
}
export function matchesVehicle(listing: Listing, vehicle: string): boolean {
  if (!vehicle) return true;
  if (vehicle.startsWith('series:')) return listing.series === vehicle.slice(7);
  // Treat bare 'crown' as the full Crown series so users selecting "クラウン" never miss クラウンクロスオーバー/スポーツ/セダン
  if (vehicle === 'crown') return listing.series === 'crown';
  return listing.vehicle === vehicle;
}
export function attributes(raw: string, conditions: string) {
  const text = (raw + ' ' + conditions).normalize('NFKC');
  const power = /ハイブリッド|P?HEV|(?<![A-Z])HV(?![A-Z])/i.test(text) ? 'HEV' as const
    : /ガソリン/.test(text) ? 'gasoline' as const : /電気自動車|\bBEV\b|\bEV\b/i.test(text) ? 'EV' as const : null;
  const seats = /(?:^|[^\d])(\d{1,2})\s*(?:人乗|名乗|人定員)/.exec(conditions.normalize('NFKC'));
  const years = /免許(?:取得)?(?:から|後)?\s*(\d+)\s*年(?!未満)(?:以上|経過)/.exec(text);
  return {
    seats: seats ? Number(seats[1]) : null, power,
    transmission: /(?:A\/?T|オートマ)/i.test(text) ? 'AT' as const : /(?:M\/?T|マニュアル)/i.test(text) ? 'MT' as const : null,
    winter: /(?:スタッドレス|冬(?:用)?タイヤ).{0,3}(?:なし|無し|不可)|ノーマルタイヤ|夏タイヤ/.test(text) ? false : /スタッドレス|冬(?:用)?タイヤ/.test(text) ? true : null,
    drivetrain: /4WD|四輪駆動|AWD/i.test(text) ? '4WD' as const : /2WD/i.test(text) ? '2WD' as const : null,
    etc: /ETC.{0,4}(?:なし|無し|非装備)/i.test(text) ? false : /ETC/i.test(text) ? true : null,
    licenseYears: years ? Number(years[1]) : null, efficiency: null,
    equipment: ['禁煙','ナビ','ETC','バックモニター','Bluetooth','ドライブレコーダー'].filter(name => conditions.normalize('NFKC').includes(name)),
  };
}
