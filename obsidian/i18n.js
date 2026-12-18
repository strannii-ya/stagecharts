'use strict';

// Obsidian reloads plugins when the user changes the app language. Keep
// language selection local to the bundle, with no per-vault preference.
function language(){
  let api;
  try { api=require('obsidian'); }
  catch(error){
    if(error.code==='MODULE_NOT_FOUND') return 'ru'; // standalone source tools
    throw error;
  }
  // getLanguage was introduced in 1.8.7. Older versions provide Moment.
  const code=api.getLanguage?.() || api.moment?.locale?.() ||
    (typeof document!=='undefined' && document.documentElement?.lang) || 'en';
  return /^ru(?:$|[-_])/i.test(code)?'ru':'en';
}
const locale=language();
const t=locale==='ru' ? (ru=>ru) : ((ru,en)=>en);
module.exports={locale,t};
