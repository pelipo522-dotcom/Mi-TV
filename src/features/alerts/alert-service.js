const validScore = score => score && score.home !== null && score.home !== undefined && score.away !== null && score.away !== undefined && Number.isFinite(Number(score.home)) && Number.isFinite(Number(score.away));
const sameScore = (a,b) => validScore(a) && validScore(b) && Number(a.home)===Number(b.home) && Number(a.away)===Number(b.away);
const keyOf = event => `${event.providerId||"unknown"}:${event.id||event.title}`;
const followed = (event,favorites) => {
 const names=new Set((favorites||[]).filter(item=>item.type==="team").map(item=>String(item.name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()));
 return [event.home?.name,event.away?.name].some(name=>name&&names.has(String(name).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()));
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
