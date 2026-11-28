// ==UserScript==
// @name         SakaLuX Faction PANIC
// @namespace    https://sakalux.ro/
// @version      0.2.4
// @description  Faction vault emergency deposit helper. Manual initiation on the faction armory page; no API key.
// @author       SakaLuX
// @match        https://www.torn.com/*
// @match        https://torn.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;
  if (window.__slxFactionPanicV1) return;
  window.__slxFactionPanicV1 = true;
  const CONF = 'SLX_FACTION_PANIC_V1';
  const POSITION_KEY = 'SLX_FACTION_PANIC_BUTTON_POSITION_V1';
  const FACTION_URL = 'https://www.torn.com/factions.php?step=your&type=1#/tab=armoury';
  const read = () => {
    try { return { ...{ reserve:'0', max:'0', useAll:false }, ...JSON.parse(localStorage.getItem(CONF)||'{}') }; }
    catch { return { reserve:'0', max:'0', useAll:false }; }
  };
  const save = data => localStorage.setItem(CONF,JSON.stringify(data));
  const parseMoney = value => {
    const str=String(value??'').trim().replace(/[$,\s]/g,'');
    const m=str.match(/^(\d+(?:\.\d+)?)([kmb])?$/i);
    if(!m)return NaN;
    return Number(m[1])*({k:1000,m:1000000,b:1000000000}[m[2]?.toLowerCase()]||1);
  };
  const dollars = n => '$'+Math.max(0,Math.floor(n)).toLocaleString('en-US');
  const onFaction = () => /\/factions\.php$/i.test(location.pathname) && /(?:^|&)step=your(?:&|$)/i.test(location.search.slice(1));
  let busy=false,pressTimer=0,suppressClick=false,noticeTimer=0;
  const css=document.createElement('style');css.textContent=`
#slx-faction-panic-button{position:fixed!important;right:14px!important;bottom:calc(145px + env(safe-area-inset-bottom,0px))!important;z-index:2147483645!important;min-width:100px!important;min-height:48px!important;padding:10px 13px!important;border:1px solid #ff7786!important;border-radius:13px!important;background:linear-gradient(180deg,#aa2339,#631421)!important;color:#fff!important;box-shadow:0 6px 25px #000b!important;font:900 13px Arial,sans-serif!important;letter-spacing:.5px!important;cursor:pointer!important;line-height:1.15!important}
#slx-faction-panic-button small{display:block!important;font:700 9px Arial,sans-serif!important;color:#ffd2d8!important;margin-top:3px!important}
#slx-faction-panic-button:disabled{opacity:.55!important}
#slx-faction-panic-notice{position:fixed!important;right:12px!important;bottom:calc(202px + env(safe-area-inset-bottom,0px))!important;z-index:2147483646!important;max-width:min(330px,calc(100vw - 24px))!important;background:#101b2b!important;color:#fff!important;border:1px solid #608db8!important;border-radius:10px!important;padding:10px 13px!important;font:12px/1.5 Arial,sans-serif!important;box-shadow:0 4px 20px #000b!important;white-space:pre-wrap!important}
#slx-faction-panic-settings{position:fixed!important;right:12px!important;bottom:calc(205px + env(safe-area-inset-bottom,0px))!important;z-index:2147483646!important;width:min(340px,calc(100vw - 24px))!important;max-height:70vh!important;overflow:auto!important;box-sizing:border-box!important;padding:14px!important;border:1px solid #547da3!important;border-radius:12px!important;background:#111b2b!important;color:#fff!important;font:13px/1.5 Arial,sans-serif!important;box-shadow:0 4px 28px #000c!important}
#slx-faction-panic-settings *{box-sizing:border-box!important}
#slx-faction-panic-settings label{display:grid!important;gap:5px!important;margin:10px 0!important}
#slx-faction-panic-settings input:not([type=checkbox]){width:100%!important;padding:9px!important;border:1px solid #4e6d8b!important;border-radius:8px!important;background:#0b1521!important;color:#fff!important}
#slx-faction-panic-settings button{padding:9px 13px!important;border:1px solid #6194c4!important;border-radius:8px!important;background:#234b71!important;color:white!important;cursor:pointer!important}
#slx-faction-panic-settings .slx-head{display:flex!important;justify-content:space-between!important;align-items:center!important}
#slx-faction-panic-settings .slx-inline-check{display:flex!important;flex-direction:row!important;align-items:center!important;gap:8px!important}
#slx-faction-panic-settings small{color:#bed1e5!important}
@media(min-width:900px){#slx-faction-panic-button{bottom:82px!important}#slx-faction-panic-notice,#slx-faction-panic-settings{bottom:140px!important}}
`;
  (document.head||document.documentElement).appendChild(css);
  function message(msg,error=false) {
    let box=document.getElementById('slx-faction-panic-notice');
    if(!box){box=document.createElement('div');box.id='slx-faction-panic-notice';box.setAttribute('role','status');document.body.appendChild(box);}
    box.textContent=String(msg);box.style.borderColor=error?'#eb6678':'#608db8';
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>box.remove(),13000);
  }
  function wallet() {
    const node=document.getElementById('user-money');
    const raw=node?.getAttribute('data-money')||node?.textContent||'';
    const value=parseMoney(raw);
    if(!Number.isFinite(value))throw Error('Could not read your wallet balance from the current page.');
    return Math.floor(value);
  }
  function depositButton(input) {
    let ancestor=input?.parentElement;
    // Include disabled buttons: the Deposit Money button is initially disabled
    // until the user enters an amount. Never confuse it with Deposit Points.
    for(let i=0;i<8&&ancestor;i++,ancestor=ancestor.parentElement){
      const buttons=[...ancestor.querySelectorAll('button,input[type="submit"],[role="button"]')];
      const found=buttons.find(b=>/^deposit money$/i.test(String(b.textContent||b.value||b.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ')));
      if(found)return found;
    }
    return null;
  }
  function depositInput(doc=document) {
    const candidates=[...doc.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])')];
    const visible=x=>!!x.getClientRects().length;
    const exact=candidates.find(x=>visible(x)&&/how much money would you like to deposit/i.test(x.getAttribute('aria-label')||''));
    if(exact)return exact;
    const named=candidates.find(x=>visible(x)&&/deposit.*money|money.*deposit/i.test(
      [x.name,x.id,x.getAttribute('aria-label'),x.getAttribute('placeholder')].filter(Boolean).join(' ')));
    if(named&&depositButton(named))return named;
    return candidates.find(x=>visible(x)&&depositButton(x))||null;
  }
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function depositConfirmation(doc,amount){
    const currency=Number(amount);
    const question=/are you sure you want to deposit\s*\$\s*([\d,]+)/i;
    const elements=[...doc.querySelectorAll('div,p,span,section,article')];
    for(const node of elements){
      const txt=String(node.textContent||'').trim();
      if(txt.length<20||txt.length>330)continue;
      const match=txt.match(question);
      if(!match||Number(match[1].replace(/,/g,''))!==currency)continue;
      const yes=[...node.querySelectorAll('a,button,[role="button"],input[type="button"],input[type="submit"]')]
        .find(el=>/^yes$/i.test(String(el.textContent||el.value||'').trim())&&el.getClientRects().length);
      const no=[...node.querySelectorAll('a,button,[role="button"],input[type="button"],input[type="submit"]')]
        .find(el=>/^no$/i.test(String(el.textContent||el.value||'').trim()));
      if(yes&&no)return yes;
    }
    return null;
  }
  function depositSucceeded(doc,amount){
    const body=doc.body?.textContent||'';
    const match=body.match(/you deposited\s*\$\s*([\d,]+)\s*into your faction(?:'|’|&#39;)s vault/i);
    return Boolean(match&&Number(match[1].replace(/,/g,''))===Number(amount));
  }
  async function confirmAndVerify(doc,amount){
    for(let i=0;i<60;i++){
      if(depositSucceeded(doc,amount))return true;
      const yes=depositConfirmation(doc,amount);
      if(yes){yes.click();break;}
      await sleep(100);
    }
    // A native confirmation must exist, otherwise the trade was not confirmed.
    for(let i=0;i<75;i++){
      if(depositSucceeded(doc,amount))return true;
      await sleep(100);
    }
    throw Error('Deposit not verified. Torn did not show a matching successful vault deposit message. Check the faction vault before retrying.');
  }
  async function submitNativeDeposit(input,amount){
    const action=depositButton(input);
    if(!action)throw Error('Deposit Money button not found. Expand the Deposit section in Faction Armory.');
    setReactInput(input,amount);
    // Allow React to enable the button after the amount input event.
    for(let i=0;i<15;i++){
      await new Promise(resolve=>setTimeout(resolve,100));
      const disabled=action.disabled||action.hasAttribute('disabled')||action.getAttribute('aria-disabled')==='true';
      if(!disabled){
        action.click();
        return;
      }
    }
    throw Error('Deposit Money button stayed disabled after entering the amount. The form did not accept the value.');
  }
  function setReactInput(input,value){
    const view=input.ownerDocument.defaultView;
    const setter=Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype,'value')?.set;
    if(setter)setter.call(input,String(value));else input.value=String(value);
    input.dispatchEvent(new view.Event('input',{bubbles:true}));
    input.dispatchEvent(new view.Event('change',{bubbles:true}));
  }
  function calculated(){
    const config=read();
    const cash=wallet();
    const reserve=config.useAll?0:parseMoney(config.reserve);
    const max=config.useAll?0:parseMoney(config.max);
    if(!Number.isFinite(reserve)||reserve<0||!Number.isFinite(max)||max<0)throw Error('Invalid spending limit or cash reserve.');
    const amount=Math.max(0,Math.floor(Math.min(cash-reserve,max>0?max:cash)));
    if(amount<=0)throw Error('No money available to deposit after applying your reserve and limit.');
    return {cash,amount,reserve};
  }
  function settings(){
    document.getElementById('slx-faction-panic-settings')?.remove();
    const data=read(),box=document.createElement('section');box.id='slx-faction-panic-settings';
    const head=document.createElement('div');head.className='slx-head';
    const title=document.createElement('strong');title.textContent='FACTION PANIC · Settings';
    const close=document.createElement('button');close.type='button';close.textContent='×';close.onclick=()=>box.remove();head.append(title,close);box.append(head);
    function field(label,initial) {
      const row=document.createElement('label');row.textContent=label;
      const input=document.createElement('input');input.type='text';input.inputMode='decimal';input.value=initial;
      row.append(input);box.append(row);return input;
    }
    const max=field('Maximum deposit (0 = all available)',data.max);
    const reserve=field('Keep cash in wallet',data.reserve);
    const row=document.createElement('label');row.className='slx-inline-check';
    const all=document.createElement('input');all.type='checkbox';all.checked=!!data.useAll;
    row.append(all,document.createTextNode('Deposit all wallet cash (ignore limits)'));box.append(row);
    const note=document.createElement('small');note.textContent='No API key needed. The PANIC button attempts a deposit from any Torn page through a hidden Faction Armory frame. This is experimental and may be blocked by Torn. Verify your faction vault balance after each attempt; the script cannot guarantee the deposit was accepted.';
    box.append(note);
    const saveButton=document.createElement('button');saveButton.type='button';saveButton.textContent='SAVE SETTINGS';
    saveButton.onclick=()=>{
      if(!Number.isFinite(parseMoney(max.value))||!Number.isFinite(parseMoney(reserve.value))||parseMoney(max.value)<0||parseMoney(reserve.value)<0){message('Invalid amount. Use values such as 0, 100k or 2m.',true);return;}
      save({max:max.value.trim()||'0',reserve:reserve.value.trim()||'0',useAll:all.checked});box.remove();message('Faction PANIC settings saved.');
    };
    box.append(saveButton);document.body.append(box);
  }
  // Experimental off-page mode: keep the current page unchanged and let Torn
  // render its normal faction deposit form inside a same-origin hidden frame.
  // Some Torn CSP/frame restrictions may prevent this entirely.
  async function hiddenArmoryDeposit(amount) {
    const frame=document.createElement('iframe');
    frame.id='slx-faction-panic-hidden-armory';
    frame.title='Faction deposit form';
    frame.style.cssText='position:fixed!important;top:-2000px!important;left:-2000px!important;width:1000px!important;height:820px!important;border:0!important;opacity:0!important;pointer-events:none!important;z-index:-1!important;';
    frame.setAttribute('aria-hidden','true');
    frame.src=FACTION_URL;
    document.body.appendChild(frame);
    const started=Date.now();
    try {
      while(Date.now()-started<18000) {
        await new Promise(resolve=>setTimeout(resolve,300));
        let doc;
        try {doc=frame.contentDocument;} catch{throw Error('Torn blocked access to the faction page in the hidden frame.');}
        if(!doc||!doc.body)continue;
        const input=depositInput(doc);
        if(!input||!depositButton(input))continue;
        await submitNativeDeposit(input,amount);
        const verified=await confirmAndVerify(doc,amount);
        return {submitted:true,verified,method:'hidden-frame'};
      }
      throw Error('Could not find a usable Faction Armory deposit form in the hidden frame. Torn may block embedded faction pages.');
    } finally {
      // Allow the native submit handler to process the click before unloading.
      await new Promise(resolve=>setTimeout(resolve,2500));
      frame.remove();
    }
  }
  async function clickPanic(){
    if(busy)return;
    busy=true;
    const button=document.getElementById('slx-faction-panic-button');
    if(button)button.disabled=true;
    try{
      if(!document.hasFocus())throw Error('Focus the Torn page before depositing.');
      const x=calculated();
      message('FACTION PANIC: preparing '+dollars(x.amount)+' deposit without leaving this page…');
      if(onFaction()) {
        const input=depositInput();
        if(!input)throw Error('Faction deposit form not visible. Expand Armory → Deposit.');
        await submitNativeDeposit(input,x.amount);
        await confirmAndVerify(document,x.amount);
        message('Faction deposit confirmed by Torn: '+dollars(x.amount)+' credited to the vault.');
      } else {
        const outcome=await hiddenArmoryDeposit(x.amount);
        if(outcome.verified)message('Torn confirmed the faction deposit of '+dollars(x.amount)+' in the hidden Armory frame. Check your wallet to confirm the refreshed balance.');
      }
    }catch(error){message('FACTION PANIC: '+String(error?.message||error),true);}
    finally{busy=false;if(button)button.disabled=false;}
  }
  function setButtonPosition(button,x,y){
    const rect=button.getBoundingClientRect();
    const width=rect.width||100,height=rect.height||48;
    const left=Math.round(Math.max(4,Math.min(window.innerWidth-width-4,x)));
    const top=Math.round(Math.max(4,Math.min(window.innerHeight-height-4,y)));
    button.style.setProperty('left',left+'px','important');
    button.style.setProperty('top',top+'px','important');
    button.style.setProperty('right','auto','important');
    button.style.setProperty('bottom','auto','important');
    return {x:left,y:top};
  }
  function restoreButtonPosition(button){
    try {
      const data=JSON.parse(localStorage.getItem(POSITION_KEY)||'null');
      if(data&&Number.isFinite(data.x)&&Number.isFinite(data.y))setButtonPosition(button,data.x,data.y);
    }catch{}
  }
  function init(){
    if(!document.body||document.getElementById('slx-faction-panic-button'))return;
    const b=document.createElement('button');b.type='button';b.id='slx-faction-panic-button';
    b.innerHTML='PANIC<small>FACTION</small>';
    b.title='Experimental: may not deposit from another page · long-press: settings';
    // Drag with mouse or touch; a stationary long press still opens settings.
    b.style.setProperty('touch-action','none','important');
    let dragging=null;
    b.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      suppressClick=false;
      clearTimeout(pressTimer);
      const rect=b.getBoundingClientRect();
      dragging={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};
      try{b.setPointerCapture(e.pointerId)}catch{}
      pressTimer=setTimeout(()=>{
        if(dragging&&!dragging.moved){suppressClick=true;settings();}
      },650);
    });
    b.addEventListener('pointermove',e=>{
      if(!dragging||e.pointerId!==dragging.id)return;
      const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
      if(!dragging.moved&&Math.hypot(dx,dy)>7){
        dragging.moved=true;
        clearTimeout(pressTimer);
        suppressClick=true;
      }
      if(!dragging.moved)return;
      setButtonPosition(b,dragging.left+dx,dragging.top+dy);
    });
    const finish=e=>{
      clearTimeout(pressTimer);
      if(!dragging||e.pointerId!==dragging.id)return;
      if(dragging.moved){
        const r=b.getBoundingClientRect();
        const pos=setButtonPosition(b,r.left,r.top);
        localStorage.setItem(POSITION_KEY,JSON.stringify(pos));
        suppressClick=true;
      }
      dragging=null;
      try{if(b.hasPointerCapture(e.pointerId))b.releasePointerCapture(e.pointerId)}catch{}
    };
    b.addEventListener('pointerup',finish);
    b.addEventListener('pointercancel',finish);
    b.addEventListener('contextmenu',e=>{e.preventDefault();suppressClick=true;clearTimeout(pressTimer);settings()});
    b.addEventListener('click',()=>{if(suppressClick){suppressClick=false;return;}clickPanic();});
    document.body.append(b);
    restoreButtonPosition(b);
    window.addEventListener('resize',()=>restoreButtonPosition(b),{passive:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
