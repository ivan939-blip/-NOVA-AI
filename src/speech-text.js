// Convert only known, standalone brand names for Ukrainian speech synthesis.
const SPOKEN_NAMES = {NOVA:'Нова',LUNA:'Луна',NYX:'Нікс',VEX:'Векс'};
export function speechText(text){
 return String(text??'').replace(/(^|[^\p{L}\p{N}_])(NOVA|LUNA|NYX|VEX)(?=$|[^\p{L}\p{N}_])/gu,(_,prefix,name)=>prefix+SPOKEN_NAMES[name]);
}
