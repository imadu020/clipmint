
// ClipMint free tools — pure logic + DOM wiring (DOM guarded for testing)
const HOOKS={
 curiosity:["Nobody talks about this part of {t}","Watch till the end — {t} gets strange","The truth about {t} nobody told you","I tried {t} so you don't have to","This one thing about {t} changes everything"],
 mistake:["Stop doing {t} like this","The biggest mistake everyone makes with {t}","You're wasting time on {t} — here's why","Never start {t} before you know this","3 mistakes killing your {t} results"],
 number:["5 things about {t} you didn't know","3 steps to {t} (step 2 is the secret)","7 seconds that explain {t}","The 1-minute guide to {t}","Top 4 {t} tricks, ranked"],
 story:["How {t} changed everything for me","The day {t} went completely wrong","I didn't believe {t} — until this happened","My honest story with {t}","What happened when I finally tried {t}"]};
function makeHooks(topic,style){const t=(topic||"your topic").trim();return (HOOKS[style]||HOOKS.curiosity).map(h=>h.replaceAll("{t}",t));}
function cleanTitle(title){return (title||"").trim().replace(/\s+/g," ").replace(/[.\s]+$/,"");}
function improveTitles(title){
 const raw=cleanTitle(title)||"Your Video Title";
 const cap=raw.charAt(0).toUpperCase()+raw.slice(1);
 const templates=[
  "The Untold Truth About {T}",
  "{T} — What Nobody Tells You",
  "I Tried {T} (Honest Results)",
  "{T} Explained in 60 Seconds",
  "Why {T} Is Blowing Up Right Now",
  "{T}: 5 Things You Missed",
  "Stop Scrolling: {T}",
  "{T} — Beginners Always Get This Wrong"];
 return templates.map(t=>t.replaceAll("{T}",cap));
}
function titleCheck(title){
 const t=cleanTitle(title);const len=t.length;
 if(!t)return{length:0,status:"empty",note:"No title entered."};
 if(len>100)return{length:len,status:"too-long",note:"This title is "+len+" characters — over YouTube's 100-character title limit, so it will be cut off. Shorten it before posting."};
 if(len>60)return{length:len,status:"long",note:"This title is "+len+" characters. It fits YouTube's 100-character limit, but on phones (where Shorts are watched) titles over ~60 characters get cut off — consider a shorter version."};
 return{length:len,status:"good",note:"This title is "+len+" characters — a good length for a Short's title field; it will display in full on phones."};
}
function countWords(s){return (s.trim().match(/\S+/g)||[]).length;}
function timeScript(text,wpm,title){const w=countWords(text);const sec=Math.round(w/wpm*60);const r={words:w,seconds:sec,
 verdict: sec<=60?("Fits a Short ("+sec+"s). "+(sec<25?"Very short — fine for a punchy hook clip.":"Good length.")):("Too long for one Short ("+sec+"s). Cut about "+(w-Math.floor(wpm))+" words to hit 60s, or split into "+Math.ceil(sec/60)+" Shorts."),
 wordsFor30:Math.round(wpm*0.5),wordsFor60:Math.round(wpm)};
 if(title!==undefined&&cleanTitle(title))r.title=titleCheck(title);
 return r;}
function splitCaptions(text,maxChars){const words=text.trim().split(/\s+/).filter(Boolean);const lines=[];let cur="";
 for(const w of words){if((cur+" "+w).trim().length<=maxChars){cur=(cur+" "+w).trim();}else{if(cur)lines.push(cur);cur=w;}}
 if(cur)lines.push(cur);return lines;}
function splitWithTitleCard(text,maxChars,title){
 const blocks=[];const t=cleanTitle(title);
 if(t)blocks.push({type:"title",text:t});
 splitCaptions(text,maxChars).forEach(l=>blocks.push({type:"line",text:l}));
 return blocks;}
if(typeof module!=="undefined"){module.exports={makeHooks,improveTitles,cleanTitle,titleCheck,countWords,timeScript,splitCaptions,splitWithTitleCard};}
if(typeof document!=="undefined"){
 const $=id=>document.getElementById(id);
 const copyBtn=t=>{const b=document.createElement("button");b.className="copybtn";b.type="button";b.textContent="Copy";b.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(t);b.textContent="Copied!";};return b;};
 const hb=$("hookBtn"); if(hb)hb.onclick=()=>{const out=$("hookOut");out.innerHTML="";const title=$("hookTopic").value;
  const hh=document.createElement("p");hh.innerHTML="<strong>Hooks built from your title:</strong>";out.appendChild(hh);
  makeHooks(title,$("hookStyle").value).forEach(h=>{const d=document.createElement("div");d.className="hookline";d.innerHTML="<span></span>";d.firstChild.textContent=h;d.appendChild(copyBtn(h));out.appendChild(d);});
  const th=document.createElement("p");th.innerHTML="<strong>Improved title ideas:</strong>";out.appendChild(th);
  improveTitles(title).forEach(t=>{const d=document.createElement("div");d.className="hookline";d.innerHTML="<span></span>";d.firstChild.textContent=t;d.appendChild(copyBtn(t));out.appendChild(d);});};
 const wp=$("wpm"); if(wp)wp.oninput=()=>{$("wpmVal").textContent=wp.value;};
 const tb=$("timerBtn"); if(tb)tb.onclick=()=>{const titleEl=$("timerTitle");const r=timeScript($("timerText").value,parseInt($("wpm").value,10),titleEl?titleEl.value:undefined);let html="";
  if(r.title)html+="<p><strong>Title:</strong> "+titleEl.value.trim()+"</p><p>"+r.title.note+"</p>";
  html+="<p><strong>"+r.words+" words · about "+r.seconds+" seconds</strong> at "+$("wpm").value+" wpm.</p><p>"+r.verdict+"</p><p class='fine'>Word targets: 30s Short ≈ "+r.wordsFor30+" words · 60s Short ≈ "+r.wordsFor60+" words.</p>";
  $("timerOut").innerHTML=html;};
 const sb=$("splitBtn"); if(sb)sb.onclick=()=>{const max=Math.max(12,parseInt($("splitMax").value,10)||32);const titleEl=$("splitTitle");const blocks=splitWithTitleCard($("splitText").value,max,titleEl?titleEl.value:"");const out=$("splitOut");const lineCount=blocks.filter(b=>b.type==="line").length;
  out.innerHTML="<p><strong>"+lineCount+" caption lines</strong> (max "+max+" chars each)"+(blocks.length&&blocks[0].type==="title"?" — opening with your title card":"")+":</p>";
  blocks.forEach((b,i)=>{const d=document.createElement("div");d.className="capline"+(b.type==="title"?" titlecard":"");d.innerHTML="<span></span>";d.firstChild.textContent=(b.type==="title"?"TITLE CARD · ":((i-(blocks[0].type==="title"?1:0))+1)+". ")+b.text;if(b.type==="line"){}out.appendChild(d);});
  const all=blocks.map(b=>b.text).join("\n");if(blocks.length)out.appendChild(copyBtn(all));};
 const of=$("orderForm"); if(of)of.addEventListener("submit",e=>{e.preventDefault();const msg="ClipMint trial claim%0A"+"Trial: "+$("ordPkg").value+"%0A"+"Video link: "+$("ordLink").value+"%0A"+"Notes: "+$("ordNotes").value;const out=$("orderOut");out.innerHTML="";const d=document.createElement("div");d.className="hookline";const span=document.createElement("span");span.textContent=decodeURIComponent(msg.replaceAll("%0A"," · "));d.appendChild(span);d.appendChild(copyBtn(decodeURIComponent(msg)));out.appendChild(d);});
}
