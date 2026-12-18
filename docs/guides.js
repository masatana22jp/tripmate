// Fictional demo itinerary. Public attraction names are examples, not reservations.
const guidedDays={};
function guide(date,overview,events){guidedDays[date]=true;day(date,'ハンガロア',overview,events)}
guide('2030-05-20','サンプル：島に到着して近所を歩く。',[
 ['13:00','マタベリ空港に到着','候補','仮の現地時刻。実際のフライトではありません。',null,'airport','Mataveri International Airport'],
 ['16:00','海辺を散歩','候補','水辺まで歩く。',null,'town','Hanga Roa']]);
guide('2030-05-21','サンプル：東海岸の遺跡を見学。',[
 ['10:00','アフ・トンガリキを見学','候補','仮の集合時刻。',null,'tongariki','Ahu Tongariki']]);
guide('2030-05-22','サンプル：火口湖を見に行く。',[
 ['14:00','ラノ・カウを眺める','候補','散策を想定。',null,'crater','Rano Kau']]);
guide('2030-05-23','サンプル：街で自由に過ごす。',[
 ['11:00','街を散策','候補','カフェと市場。',null,'town','Hanga Roa']]);
guide('2030-05-24','サンプル：チェックアウトと空港移動。',[
 ['10:00','宿を出発','候補','空港への移動を確認。',null,'luggage']]);
