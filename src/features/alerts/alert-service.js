// Avisos de equipos favoritos (Mi-TV 0.7.0, mejora 3 de la tanda 1).
//
// Módulo PURO: no toca DOM, Notification ni localStorage. La UI decide cómo
// entregar cada aviso (toast dentro de la app siempre que esté abierta y
// notificación del sistema solo si hay permiso). Límite declarado en la UI:
// sin servidor push, iOS puede suspender la PWA al salir y no se garantiza
// ningún aviso con la app cerrada.
const validScore = score => score && score.home !== null && score.home !== undefined && score.away !== null && score.away !== undefined && Number.isFinite(Number(score.home)) && Number.isFinite(Number(score.away));
const sameScore = (a,b) => validScore(a) && validScore(b) && Number(a.home)===Number(b.home) && Number(a.away)===Number(b.away);
const keyOf = event => `${event.providerId||"unknown"}:${event.id||event.title}`;
const plainName = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const followed = (event,favorites) => {
 const names=new Set((favorites||[]).filter(item=>item.type==="team").map(item=>plainName(item.name)));
 return [event.home?.name,event.away?.name].some(name=>name&&names.has(plainName(name)));
};
export function detectFavoriteEventUpdates(previous,current,favorites){
 const updates=[];
 const before=new Map((previous||[]).map(event=>[keyOf(event),event]));
 for(const event of current||[]){
  if(!followed(event,favorites))continue;
  const old=before.get(keyOf(event));
  if(!old)continue;
  const base={eventKey:keyOf(event),title:event.title,competition:event.competition||null,home:event.home?.name||null,away:event.away?.name||null,score:event.score||null};
  if(old.status!=="live"&&event.status==="live")updates.push({...base,type:"started",dedupeKey:keyOf(event)+":started"});
  if(!sameScore(old.score,event.score)) {
   if(validScore(old.score)&&validScore(event.score))updates.push({...base,type:"score_changed",dedupeKey:keyOf(event)+":score:"+event.score.home+"-"+event.score.away});
  }
  if(old.status!=="finished"&&event.status==="finished")updates.push({...base,type:"finished",dedupeKey:keyOf(event)+":finished"});
 }
 return updates;
}
export function mergeEventSnapshot(previous,current,max=500){
 const map=new Map((previous||[]).map(event=>[keyOf(event),event]));
 for(const event of current||[])map.set(keyOf(event),event);
 return [...map.values()].slice(-max);
}

// Antelación del aviso previo al partido, en minutos. Solo estos valores:
// cualquier otra cosa guardada cae al valor por defecto (30).
export const PRE_MATCH_LEAD_OPTIONS = Object.freeze([15, 30, 60]);
export const PRE_MATCH_LEAD_DEFAULT = 30;
export function normalizePreMatchLead(value){
 const minutes=Number(value);
 return PRE_MATCH_LEAD_OPTIONS.includes(minutes)?minutes:PRE_MATCH_LEAD_DEFAULT;
}

/**
 * Avisos previos: partidos programados de equipos favoritos que empiezan
 * dentro de la ventana (ahora, ahora + antelación]. Sin hora confirmada por
 * la fuente no hay aviso: nunca se estima una hora de inicio.
 *
 * `emittedKeys` permite a la UI llevar conjuntos separados para el toast
 * (app abierta) y para la notificación (con permiso), de modo que conceder
 * el permiso después no pierda la notificación ni duplique el toast.
 * La clave incluye la antelación: si el usuario la cambia, el aviso puede
 * volver a emitirse una vez con la nueva antelación.
 */
export function detectPreMatchAlerts(events,favorites,{now=Date.now(),leadMinutes=PRE_MATCH_LEAD_DEFAULT,emittedKeys=[]}={}){
 const lead=normalizePreMatchLead(leadMinutes);
 const emitted=new Set(emittedKeys||[]);
 const alerts=[];
 for(const event of events||[]){
  if(!event||event.status!=="scheduled"||!event.startTime)continue;
  if(!followed(event,favorites))continue;
  const start=Date.parse(event.startTime);
  if(!Number.isFinite(start))continue;
  const msUntil=start-now;
  if(msUntil<=0||msUntil>lead*60_000)continue;
  const dedupeKey=keyOf(event)+":pre:"+lead;
  if(emitted.has(dedupeKey))continue;
  alerts.push({
   type:"prematch",
   eventKey:keyOf(event),
   dedupeKey,
   title:event.title,
   competition:event.competition||null,
   home:event.home?.name||null,
   away:event.away?.name||null,
   startTime:event.startTime,
   leadMinutes:lead,
   minutesUntil:Math.max(1,Math.ceil(msUntil/60_000))
  });
 }
 return alerts.sort((a,b)=>Date.parse(a.startTime)-Date.parse(b.startTime));
}
