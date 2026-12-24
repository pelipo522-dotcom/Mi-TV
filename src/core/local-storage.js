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
export function writeLocalList(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
export function rememberRadioSource(id){if(!id)return;writeLocalList(RADIO_RECENTS_KEY,[id,...readLocalList(RADIO_RECENTS_KEY).filter(item=>item!==id)].slice(0,5));try{localStorage.setItem(LAST_RADIO_KEY,id)}catch{}}
export function radioSourceIsFavorite(id){return readLocalList(RADIO_FAVORITES_KEY).includes(id)}
export function getFavorites(){try{return JSON.parse(localStorage.getItem(FAVORITES_KEY)||"[]")}catch{return[]}}
export function setFavorites(v){try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(v))}catch{}}
export function getAlertSetting(){try{return localStorage.getItem(ALERTS_KEY)==="true"}catch{return false}}
export function saveAlertSetting(v){try{localStorage.setItem(ALERTS_KEY,String(v))}catch{}}
export function getAlerted(){try{return JSON.parse(localStorage.getItem(ALERTED_KEY)||"[]")}catch{return[]}}
export function saveAlerted(v){try{localStorage.setItem(ALERTED_KEY,JSON.stringify(v.slice(-250)))}catch{}}
export function getAlertSnapshot(){try{return JSON.parse(localStorage.getItem(ALERT_SNAPSHOT_KEY)||"[]")}catch{return[]}}
export function saveAlertSnapshot(v){try{localStorage.setItem(ALERT_SNAPSHOT_KEY,JSON.stringify(v))}catch{}}
export function getMatchToasted(){try{return JSON.parse(localStorage.getItem(MATCH_TOASTED_KEY)||"[]")}catch{return[]}}
export function saveMatchToasted(v){try{localStorage.setItem(MATCH_TOASTED_KEY,JSON.stringify(v.slice(-250)))}catch{}}
// Antelación del aviso previo (minutos). La validación de valores vive en
// alert-service (normalizePreMatchLead); aquí solo se guarda el número.
export function getPreMatchLead(){try{const value=Number(localStorage.getItem(PRE_MATCH_LEAD_KEY));return Number.isFinite(value)&&value>0?value:null}catch{return null}}
export function savePreMatchLead(v){try{localStorage.setItem(PRE_MATCH_LEAD_KEY,String(v))}catch{}}
