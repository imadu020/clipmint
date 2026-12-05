
// ClipMint free tools — pure logic + DOM wiring (DOM guarded for testing)
const HOOKS={
 curiosity:["Nobody talks about this part of {t}","Watch till the end — {t} gets strange","The truth about {t} nobody told you","I tried {t} so you don't have to","This one thing about {t} changes everything"],
 mistake:["Stop doing {t} like this","The biggest mistake everyone makes with {t}","You're wasting time on {t} — here's why","Never start {t} before you know this","3 mistakes killing your {t} results"],
 number:["5 things about {t} you didn't know","3 steps to {t} (step 2 is the secret)","7 seconds that explain {t}","The 1-minute guide to {t}","Top 4 {t} tricks, ranked"],
 story:["How {t} changed everything for me","The day {t} went completely wrong","I didn't believe {t} — until this happened","My honest story with {t}","What happened when I finally tried {t}"]};
function makeHooks(topic,style){const t=(topic||"your topic").trim();return (HOOKS[style]||HOOKS.curiosity).map(h=>h.replaceAll("{t}",t));}
function countWords(s){return (s.trim().match(/\S+/g)||[]).length;}
function timeScript(text,wpm){const w=countWords(text);const sec=Math.round(w/wpm*60);return{words:w,seconds:sec,
 verdict: sec<=60?("Fits a Short ("+sec+"s). "+(sec<25?"Very short — fine for a punchy hook clip.":"Good length.")):("Too long for one Short ("+sec+"s). Cut about "+(w-Math.floor(wpm))+" words to hit 60s, or split into "+Math.ceil(sec/60)+" Shorts."),
 wordsFor30:Math.round(wpm*0.5),wordsFor60:Math.round(wpm)};}
function splitCaptions(text,maxChars){const words=text.trim().split(/\s+/).filter(Boolean);const lines=[];let cur="";
 for(const w of words){if((cur+" "+w).trim().length<=maxChars){cur=(cur+" "+w).trim();}else{if(cur)lines.push(cur);cur=w;}}
 if(cur)lines.push(cur);return lines;}
if(typeof module!=="undefined"){module.exports={makeHooks,timeScript,splitCaptions,countWords};}
if(typeof document!=="undefined"){
 const $=id=>document.getElementById(id);
 const copyBtn=t=>{const b=document.createElement("button");b.className="copybtn";b.type="button";b.textContent="Copy";b.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(t);b.textContent="Copied!";};return b;};
 const hb=$("hookBtn"); if(hb)hb.onclick=()=>{const out=$("hookOut");out.innerHTML="";makeHooks($("hookTopic").value,$("hookStyle").value).forEach(h=>{const d=document.createElement("div");d.className="hookline";d.innerHTML="<span></span>";d.firstChild.textContent=h;d.appendChild(copyBtn(h));out.appendChild(d);});};
 const wp=$("wpm"); if(wp)wp.oninput=()=>{$("wpmVal").textContent=wp.value;};
 const tb=$("timerBtn"); if(tb)tb.onclick=()=>{const r=timeScript($("timerText").value,parseInt($("wpm").value,10));$("timerOut").innerHTML="<p><strong>"+r.words+" words · about "+r.seconds+" seconds</strong> at "+$("wpm").value+" wpm.</p><p>"+r.verdict+"</p><p class='fine'>Word targets: 30s Short ≈ "+r.wordsFor30+" words · 60s Short ≈ "+r.wordsFor60+" words.</p>";};
 const sb=$("splitBtn"); if(sb)sb.onclick=()=>{const max=Math.max(12,parseInt($("splitMax").value,10)||32);const lines=splitCaptions($("splitText").value,max);const out=$("splitOut");out.innerHTML="<p><strong>"+lines.length+" caption lines</strong> (max "+max+" chars each):</p>";lines.forEach((l,i)=>{const d=document.createElement("div");d.className="capline";d.innerHTML="<span></span>";d.firstChild.textContent=(i+1)+". "+l;out.appendChild(d);});const all=lines.join("\n");if(lines.length){out.appendChild(copyBtn(all));}};
 const of=$("orderForm"); if(of)of.addEventListener("submit",e=>{e.preventDefault();const msg="ClipMint order%0A"+"Package: "+$("ordPkg").value+"%0A"+"Video link: "+$("ordLink").value+"%0A"+"Notes: "+$("ordNotes").value;const out=$("orderOut");out.innerHTML="";const d=document.createElement("div");d.className="hookline";const span=document.createElement("span");span.textContent=decodeURIComponent(msg.replaceAll("%0A"," · "));d.appendChild(span);d.appendChild(copyBtn(decodeURIComponent(msg)));out.appendChild(d);});
}
