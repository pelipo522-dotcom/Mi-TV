// Preferencias y estado local de Mi-TV. Solo se guardan ajustes y favoritos
// deportivos en el dispositivo; no se envían datos personales a ningún servidor.
export const FAVORITES_KEY = "mi-tv:favorites:v1";
export const ALERTS_KEY = "mi-tv:alerts:v1";
export const ALERTED_KEY = "mi-tv:alerted:v1";
export const ALERT_SNAPSHOT_KEY = "mi-tv:alert-snapshot:v1";
export const MATCH_TOASTED_KEY = "mi-tv:match-toasted:v1";
export const PRE_MATCH_LEAD_KEY = "mi-tv:prematch-lead:v1";
export const RADIO_FAVORITES_KEY = "mi-tv:radio-favorites:v1";
export const RADIO_RECENTS_KEY = "mi-tv:radio-recents:v1";
export const PLAYBACK_MODE_KEY = "mi-tv:playback-mode:v1";
export const LAST_RADIO_KEY = "mi-tv:last-radio:v1";
export const RADIO_DELAY_KEY = "mi-tv:radio-delay:v1";
export const VIDEO_VOLUME_KEY = "mi-tv:video-volume:v1";
export const RADIO_VOLUME_KEY = "mi-tv:radio-volume:v1";
export const PLAYBACK_MODES = ["radio", "video-radio", "video-original", "video-muted", "video"];

export function readPlaybackMode(){try{const value=localStorage.getItem(PLAYBACK_MODE_KEY);return PLAYBACK_MODES.includes(value)?value:"video"}catch{return"video"}}
export function savePlaybackMode(value){if(!PLAYBACK_MODES.includes(value))return;try{localStorage.setItem(PLAYBACK_MODE_KEY,value)}catch{}}
export function readLastRadioId(){try{return localStorage.getItem(LAST_RADIO_KEY)||""}catch{return""}}
export function readRadioDelay(){try{const value=Number(localStorage.getItem(RADIO_DELAY_KEY));return [0,3,5,10,15,20,30].includes(value)?value:0}catch{return 0}}
export function saveRadioDelay(value){try{localStorage.setItem(RADIO_DELAY_KEY,String(value))}catch{}}
export function readStoredVolume(key){try{const value=Number(localStorage.getItem(key));return Number.isFinite(value)&&localStorage.getItem(key)!==null?Math.min(1,Math.max(0,value)):1}catch{return 1}}
export function writeStoredVolume(key,value){try{localStorage.setItem(key,String(Math.min(1,Math.max(0,Number(value)||0))))}catch{}}
export function readLocalList(key){try{const value=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(value)?value:[]}catch{return[]}}
// Lectura tolerante de preferencias de versiones anteriores: un valor
// guardado como JSON ("\"light\"") y uno en texto plano (light) deben
// leerse igual, para que actualizar nunca pierda el ajuste ya guardado.
export function readPlainPreference(key, allowed, fallback){
  try{
    let value=localStorage.getItem(key);
    if(value===null)return fallback;
    if(value.startsWith('"')){try{value=JSON.parse(value)}catch{/* se valida abajo */}}
    return allowed.includes(value)?value:fallback;
  }catch{return fallback}
}
export function readThemeMode(){
  const mode=readPlainPreference("mi-tv-theme-mode",["auto","dark","light"],null);
  if(mode)return mode;
  return readPlainPreference("mi-tv-theme",["dark","light"],"dark");
}
export function readTextSize(){return readPlainPreference("mi-tv-text-size",["normal","large"],"normal")}
export function readLocalArray(key){return readLocalList(key)}
export function readLocalObject(key){
  try{const value=JSON.parse(localStorage.getItem(key)||"{}");
    return value&&typeof value==="object"&&!Array.isArray(value)?value:{}}catch{return{}}
}
export function readLocalBoolean(key){
  try{return JSON.parse(localStorage.getItem(key)||"false")===true}catch{return false}
}
export function writeLocalList(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
export function rememberRadioSource(id){if(!id)return;writeLocalList(RADIO_RECENTS_KEY,[id,...readLocalList(RADIO_RECENTS_KEY).filter(item=>item!==id)].slice(0,5));try{localStorage.setItem(LAST_RADIO_KEY,id)}catch{}}
export function radioSourceIsFavorite(id){return readLocalList(RADIO_FAVORITES_KEY).includes(id)}
export function getFavorites(){
  return readLocalList(FAVORITES_KEY).filter(item=>item&&typeof item==="object"
    &&typeof item.name==="string"&&item.name.trim()&&typeof item.type==="string")
    .map(item=>({...item,key:typeof item.key==="string"&&item.key?item.key:item.type+":"+(item.id??item.name)}));
}
export function setFavorites(v){try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(v))}catch{}}
export function getAlertSetting(){try{return localStorage.getItem(ALERTS_KEY)==="true"}catch{return false}}
export function saveAlertSetting(v){try{localStorage.setItem(ALERTS_KEY,String(v))}catch{}}
export function getAlerted(){return readLocalList(ALERTED_KEY).filter(item=>typeof item==="string")}
export function saveAlerted(v){try{localStorage.setItem(ALERTED_KEY,JSON.stringify(v.slice(-250)))}catch{}}
export function getAlertSnapshot(){return readLocalList(ALERT_SNAPSHOT_KEY).filter(item=>item&&typeof item==="object")}
export function saveAlertSnapshot(v){try{localStorage.setItem(ALERT_SNAPSHOT_KEY,JSON.stringify(v))}catch{}}
export function getMatchToasted(){return readLocalList(MATCH_TOASTED_KEY).filter(item=>typeof item==="string")}
export function saveMatchToasted(v){try{localStorage.setItem(MATCH_TOASTED_KEY,JSON.stringify(v.slice(-250)))}catch{}}
// Antelación del aviso previo (minutos). La validación de valores vive en
// alert-service (normalizePreMatchLead); aquí solo se guarda el número.
export function getPreMatchLead(){try{const value=Number(localStorage.getItem(PRE_MATCH_LEAD_KEY));return Number.isFinite(value)&&value>0?value:null}catch{return null}}
export function savePreMatchLead(v){try{localStorage.setItem(PRE_MATCH_LEAD_KEY,String(v))}catch{}}
