'use strict';
const {arrangement}=require('./songs');

const valid=value=>Number.isInteger(value) && Math.abs(value)<=12 ? value : 0;
// Folder playback used to alternate between a per-note and a per-folder
// settings key depending on how the stage was opened.
function slot(set,track){
  const {file,note}=track.song;
  const path=file.path;
  const scope=set.kind==='set' ? set.id : 'note:'+path;
  const name=arrangement(note,track.block);
  const key=(id,variant)=>JSON.stringify([id,path,variant]);
  const legacy=set.kind==='set'?[scope]:[scope,'folder:'+file.parent.path];
  return {
    id:name===null?null:key(scope,name),
    temporary:key(scope,track.block),
    oldKeys:legacy.map(id=>key(id,0))
  };
}

class Transpositions {
  constructor(data){
    this.data=data;
    this.session=new WeakMap();
    this.multiple=new Set();
    for(const raw of Object.keys(data.shifts||{})){
      try {
        const tuple=JSON.parse(raw);
        if(Array.isArray(tuple) && Number.isInteger(tuple[2]) && tuple[2]>0) this.multiple.add(tuple[1]);
      } catch { /* Leave unknown settings intact. */ }
    }
  }
  get(set,track){
    if(!track.song?.note.blocks[track.block]) return 0;
    const {id,temporary,oldKeys}=slot(set,track);
    if(!id) return this.session.get(track.song)?.get(temporary)||0;
    const shifts=this.data.shifts;
    if(!shifts) return 0;
    if(shifts[id]!==undefined) return valid(shifts[id]);
    // An old block number does not identify an arrangement in a multi-chart
    // note. Leave those values untouched and don't guess which song to shift.
    if(track.song.note.blocks.length!==1 || this.multiple.has(track.song.file.path)) return 0;
    const old=oldKeys.map(k=>valid(shifts[k])).filter(Boolean);
    return new Set(old).size===1 ? old[0] : 0;
  }
  set(set,track,value){
    const {id,temporary,oldKeys}=slot(set,track);
    if(!id){
      if(!this.session.has(track.song)) this.session.set(track.song,new Map());
      this.session.get(track.song).set(temporary,valid(value));
      return;
    }
    const data=this.data;
    if(!data.shifts || typeof data.shifts!=='object' || Array.isArray(data.shifts)) data.shifts={};
    if(track.song.note.blocks.length===1) for(const k of oldKeys) delete data.shifts[k];
    if(value) data.shifts[id]=valid(value);
    else delete data.shifts[id];
  }
}

module.exports={Transpositions};
