import{j as $,E as rt}from"./index-DcwLrQWr.js";import{r as X}from"./icons-vendor-7JbaF1Ai.js";import{V as Qe,I as Je,c as Oe,d as Ie}from"./charts-vendor-DsHS2P-u.js";const J={basisType:"ALMA",basisLen:3,useRes:!0,intRes:4,offsetSigma:5,offsetALMA:.85,delayOffset:0,tradeType:"BOTH",useAtr1:!1,useAtr2:!1,useVol:!1,useEmaRsi:!1,useEma200:!0,useAdx:!0,adxVariant:"ORIGINAL",adxThreshold:18,useRsiCustom:!1,useBb:!1,useDemaAtr:!0,haCandles:!0,periodDema:7,periodAtr:14,factorAtr:1.5,tp1Pct:1.4,tp2Pct:2.8,tp3Pct:4.5,useTrail:!0,trailPct:1.2,trailAfterTp1:!0,beAfterTp1:!0,mainRibbonLen:180};function lt(e){if(!e)return{...J};const o=e;return Number(o.intRes)===18&&Number(o.basisLen)===2&&o.useEma200===!1&&o.useAdx===!1&&Number(o.adxThreshold)===25&&Number(o.factorAtr)===1.7&&Number(o.tp1Pct)===1.5&&Number(o.trailPct)===2?{...J}:{...J,...e,basisLen:Math.max(1,Number(o.basisLen??J.basisLen)),intRes:Math.max(1,Number(o.intRes??J.intRes)),offsetSigma:Math.max(1,Number(o.offsetSigma??J.offsetSigma)),offsetALMA:Number(o.offsetALMA??J.offsetALMA),delayOffset:Math.max(0,Number(o.delayOffset??J.delayOffset)),tp1Pct:Number(o.tp1Pct??J.tp1Pct),tp2Pct:Number(o.tp2Pct??J.tp2Pct),tp3Pct:Number(o.tp3Pct??J.tp3Pct),trailPct:Number(o.trailPct??J.trailPct),mainRibbonLen:Math.max(21,Number(o.mainRibbonLen??J.mainRibbonLen))}}function re(e,o){const l=Math.max(1,Math.round(o)),t=new Array(e.length).fill(NaN),n=l*(l+1)/2;for(let r=l-1;r<e.length;r++){let i=0;for(let a=0;a<l;a++)i+=(e[r-l+1+a]??0)*(a+1);t[r]=i/n}return t}function tt(e,o){const l=Y(e,o),t=l.map((r,i)=>Number.isFinite(r)?r:e[i]??0),n=Y(t,o);return l.map((r,i)=>Number.isFinite(r)&&Number.isFinite(n[i])?2*r-n[i]:NaN)}function at(e,o){const l=Y(e,o),t=l.map((a,s)=>Number.isFinite(a)?a:e[s]??0),n=Y(t,o),r=n.map((a,s)=>Number.isFinite(a)?a:t[s]??0),i=Y(r,o);return l.map((a,s)=>Number.isFinite(a)&&Number.isFinite(n[s])&&Number.isFinite(i[s])?3*(a-n[s])+i[s]:NaN)}function st(e,o,l){const t=Math.max(1,Math.round(l)),n=e.map((a,s)=>a*(o[s]??1)),r=Q(n,t),i=Q(o,t);return r.map((a,s)=>Number.isFinite(a)&&(i[s]??0)>0?a/i[s]:NaN)}function ot(e,o){const l=Math.max(1,Math.round(o)),t=new Array(e.length).fill(NaN),n=Q(e,l);for(let r=0;r<e.length;r++)r<l-1||(r===l-1||!Number.isFinite(t[r-1])?t[r]=n[r]??e[r]??0:t[r]=(t[r-1]*(l-1)+(e[r]??0))/l);return t}function ct(e,o){const l=Math.max(2,Math.round(o)),t=re(e,Math.max(1,Math.round(l/2))),n=re(e,l),r=e.map((i,a)=>Number.isFinite(t[a])&&Number.isFinite(n[a])?2*t[a]-n[a]:e[a]??0);return re(r,Math.max(1,Math.round(Math.sqrt(l))))}function ht(e,o,l=0){const t=Math.max(2,Math.round(o)),n=new Array(e.length).fill(NaN);for(let r=t-1;r<e.length;r++){let i=0,a=0,s=0,h=0;for(let u=0;u<t;u++){const b=e[r-t+1+u]??0;i+=u,a+=b,s+=u*b,h+=u*u}const c=t*h-i*i,f=c===0?0:(t*s-i*a)/c,m=(a-f*i)/t;n[r]=m+f*(t-1-l)}return n}function nt(e,o,l=.85,t=6){const n=Math.max(1,Math.round(o)),r=new Array(e.length).fill(NaN);if(n===1)return[...e];const i=Math.max(.1,t),a=l*(n-1),s=n/i,h=new Array(n);let c=0;for(let f=0;f<n;f++){const m=Math.exp(-((f-a)*(f-a))/(2*s*s));h[f]=m,c+=m}for(let f=n-1;f<e.length;f++){let m=0;for(let u=0;u<n;u++)m+=(e[f-n+1+u]??0)*h[u];r[f]=c>0?m/c:e[f]}return r}function ft(e,o){const l=Math.max(2,Math.round(o)),t=new Array(e.length).fill(0),n=Math.exp(-1.414*Math.PI/l),i=2*n*Math.cos(1.414*Math.PI/l),a=-n*n,s=1-i-a;for(let h=0;h<e.length;h++){const c=e[h]??0,f=e[Math.max(0,h-1)]??c,m=t[Math.max(0,h-1)]??c,u=t[Math.max(0,h-2)]??c;t[h]=h<2?c:s*((c+f)/2)+i*m+a*u}return t}function Pe(e,o,l,t=5,n=.85,r){switch(e){case"EMA":return Y(o,l);case"DEMA":return tt(o,l);case"TEMA":return at(o,l);case"WMA":return re(o,l);case"VWMA":return st(o,r??o.map(()=>1),l);case"SMMA":return ot(o,l);case"HullMA":return ct(o,l);case"LSMA":return ht(o,l,t);case"ALMA":return nt(o,l,n,t);case"TMA":{const i=Q(o,l);return Q(i.map((a,s)=>Number.isFinite(a)?a:o[s]??0),l)}case"SSMA":return ft(o,l);case"SMA":default:return Q(o,l)}}function mt(e){const o=[];for(let l=0;l<e.length;l++){const t=e[l],n=(t.open+t.high+t.low+t.close)/4,r=l===0?(t.open+t.close)/2:(o[l-1].open+o[l-1].close)/2,i=Math.max(t.high,r,n),a=Math.min(t.low,r,n);o.push({timestamp:t.timestamp,open:r,high:i,low:a,close:n,volume:t.volume})}return o}function dt(e,o={}){if(!e.length)return[];const t=(o.haCandles!==!1?mt(e):e).map(b=>b.close),n=tt(t,o.periodDema??7),r=Re(e,o.periodAtr??14),i=o.factorAtr??1.5,a=[],s=Number.isFinite(n[0])?n[0]:t[0],h=Number.isFinite(r[0])?r[0]:s*.006;let c=s+h*i,f=s-h*i,m=s,u="BULL";for(let b=0;b<e.length;b++){const M=Number.isFinite(n[b])?n[b]:t[b],L=(Number.isFinite(r[b])?r[b]:M*.006)*i,V=M+L,E=M-L,U=b===0||V<c||m>c?V:c,W=b===0||E>f||m<f?E:f;b>0&&(u==="BEAR"&&M>c?u="BULL":u==="BULL"&&M<f&&(u="BEAR"));const le=u==="BULL"?W:U;c=U,f=W,m=M,a.push({time:Math.floor(e[b].timestamp/1e3),value:le,trend:u})}return a}function ut(e,o={}){if(e.length<15)return{bands:[],series:[],bullCross:!1,bearCross:!1};const l=1.61803398875,t=Math.max(21,Math.min(o.mainLen??180,Math.floor(e.length*.85))),n=o.offsetAlma??.85,r=o.sigmaAlma??6,i=e.map(L=>L.close),a=[t];for(let L=1;L<8;L++)a.push(Math.max(3,Math.round(a[L-1]/l)));const s=a.map(L=>nt(i,L,n,r)),h=["#22c55e","#10b981","#14b8a6","#06b6d4","#3b82f6","#6366f1","#a855f7","#ec4899"],c=s.map((L,V)=>({label:`ALMA #${V+1} (${a[V]})`,color:h[V]??"#3b82f6",points:L.map((E,U)=>({time:Math.floor(e[U].timestamp/1e3),value:E})).filter(E=>Number.isFinite(E.value))})),f=s[7],m=s[6],u=e.length-1,b=Math.max(0,u-1),M=Number.isFinite(f[u])&&Number.isFinite(m[u])&&f[b]<=m[b]&&f[u]>m[u],F=Number.isFinite(f[u])&&Number.isFinite(m[u])&&f[b]>=m[b]&&f[u]<m[u];return{bands:c,series:s,bullCross:M,bearCross:F}}function pt(e,o,l,t){const n=e.length,r=new Array(n).fill(20);if(n<o+5)return r;let i=0,a=0,s=0;const h=new Array(n).fill(0);for(let f=1;f<n;f++){const m=e[f],u=e[f-1],b=Math.max(m.high-m.low,Math.abs(m.high-u.close),Math.abs(m.low-u.close)),M=m.high-u.high>u.low-m.low?Math.max(m.high-u.high,0):0,F=u.low-m.low>m.high-u.high?Math.max(u.low-m.low,0):0;i=i-i/o+b,a=a-a/o+M,s=s-s/o+F;const L=i>0?a/i*100:0,V=i>0?s/i*100:0,E=L+V;h[f]=E>0?Math.abs(L-V)/E*100:0}return t==="MASANAKAMURA"?Q(h,o).map(m=>Number.isFinite(m)?m:20):ot(h,l).map(f=>Number.isFinite(f)?f:20)}function gt(e){return{"1m":6e4,"3m":18e4,"5m":3e5,"15m":9e5,"30m":18e5,"1h":36e5,"2h":72e5,"4h":144e5,"1d":864e5,"1w":6048e5}[e]??9e5}function St(e,o="15m",l){var de,ue;const t=lt(l);if(e.length<25)return{outputs:[],closeSeriesAlt:[],openSeriesAlt:[],demaAtr:[],almaRibbon:{bands:[],series:[],bullCross:!1,bearCross:!1},markers:[]};const n=gt(o),r=t.delayOffset,i=e.map((w,d)=>e[Math.max(0,d-r)].close),a=e.map((w,d)=>e[Math.max(0,d-r)].open),s=e.map(w=>w.volume),h=Pe(t.basisType,i,t.basisLen,t.offsetSigma,t.offsetALMA,s),c=Pe(t.basisType,a,t.basisLen,t.offsetSigma,t.offsetALMA,s);let f=[...h],m=[...c];if(t.useRes&&t.intRes>1){const w=Math.min(t.intRes,Math.max(2,Math.floor(e.length/Math.max(4,t.basisLen+2)))),d=[];for(let C=0;C+w-1<e.length;C+=w){const S=C+w-1;let R=0;for(let q=C;q<=S;q++)R+=e[q].volume;d.push({closeTimeIdx:S,open:e[Math.max(0,C-r)].open,close:e[Math.max(0,S-r)].close,volume:R})}if(d.length>=t.basisLen+1){const C=d.map(y=>y.open),S=d.map(y=>y.close),R=d.map(y=>y.volume),q=Pe(t.basisType,S,t.basisLen,t.offsetSigma,t.offsetALMA,R),B=Pe(t.basisType,C,t.basisLen,t.offsetSigma,t.offsetALMA,R);let I=-1;for(let y=0;y<e.length;y++){for(;I+1<d.length&&d[I+1].closeTimeIdx<=y;)I++;I>=0&&Number.isFinite(q[I])&&Number.isFinite(B[I])&&(f[y]=q[I],m[y]=B[I])}}}const u=e.map(w=>w.close),b=Re(e,14),M=it(u,14),F=Y(M.map(w=>Number.isFinite(w)?w:50),20),L=Y(u,20),V=Y(u,Math.min(200,Math.max(20,Math.floor(e.length*.7)))),E=Q(s,14),U=bt(u,20,2),W=pt(e,14,14,t.adxVariant),le=dt(e,{haCandles:t.haCandles,periodDema:t.periodDema,periodAtr:t.periodAtr,factorAtr:t.factorAtr}),oe=ut(e,{mainLen:t.mainRibbonLen,offsetAlma:t.offsetALMA,sigmaAlma:6}),Ve=u.map((w,d)=>d>0?Math.max(w-u[d-1],0):0),ce=u.map((w,d)=>d>0?Math.max(u[d-1]-w,0):0),De=Y(Ve,14),ve=Y(ce,14),Se=u.map((w,d)=>{const C=De[d]??1,S=ve[d]??1;return!Number.isFinite(C)||!Number.isFinite(S)||S<=0?50:100-100/(1+C/S)}),ye=Y(Se,30),he=[],fe=[],me=[],ae=[];for(let w=0;w<e.length;w++){const d=e[w],C=Math.floor(d.timestamp/1e3),S=f[w],R=m[w],q=w>0?f[w-1]:S,B=w>0?m[w-1]:R;Number.isFinite(S)&&Number.isFinite(R)&&(fe.push({time:C,value:S}),me.push({time:C,value:R}));const I=Number.isFinite(b[w])?b[w]:d.close*.008,y=Number.isFinite(M[w])?M[w]:50,O=le[w],Fe=w>1&&Number.isFinite(S)&&Number.isFinite(R)&&Number.isFinite(q)&&Number.isFinite(B)&&q<=B&&S>R,ke=w>1&&Number.isFinite(S)&&Number.isFinite(R)&&Number.isFinite(q)&&Number.isFinite(B)&&q>=B&&S<R;let H=Fe&&(t.tradeType==="BOTH"||t.tradeType==="LONG"),v=ke&&(t.tradeType==="BOTH"||t.tradeType==="SHORT");if(t.useAtr1&&w>=20){const D=b.slice(w-19,w+1).filter(Number.isFinite),z=D.length?Math.max(...D):I,se=D.length?Math.min(...D):I,xe=z>se?(I-se)/(z-se):.5;xe<=.2&&(H=!1),xe<=.5&&(v=!1)}if(t.useAtr2&&w>=2){const D=b[w-2];Number.isFinite(D)&&!(I>D)&&(H=!1,v=!1)}if(t.useVol&&Number.isFinite(E[w])&&(d.volume>E[w]*1.5||(H=!1,v=!1)),t.useEmaRsi){const D=L[w]??d.close,z=F[w]??50;d.close>D&&y>60&&y>z||(H=!1),d.close<D&&y<40&&y<z||(v=!1)}if(t.useEma200){const D=V[w],z=V[Math.max(0,w-4)];Number.isFinite(D)&&(d.close>D&&(!Number.isFinite(z)||D>=z*.9995)||(H=!1),d.close<D&&(!Number.isFinite(z)||D<=z*1.0005)||(v=!1))}if(t.useAdx&&w>=1&&W[w]<t.adxThreshold&&(H=!1,v=!1),t.useRsiCustom){const D=Se[w]??50,z=ye[w]??50;D>50||D>z||(H=!1),D<50||D<z||(v=!1)}t.useBb&&w>=1&&(Number.isFinite(U.upper[w])&&Number.isFinite(U.upper[w-1])&&!(U.upper[w]>U.upper[w-1])&&(H=!1),Number.isFinite(U.lower[w])&&Number.isFinite(U.lower[w-1])&&!(U.lower[w]<U.lower[w-1])&&(v=!1)),t.useDemaAtr&&O&&(O.trend!=="BULL"&&(H=!1),O.trend!=="BEAR"&&(v=!1));const pe=(de=oe.series[7])==null?void 0:de[w],ne=(ue=oe.series[3])==null?void 0:ue[w],ee=L[w]??d.close;Number.isFinite(pe)&&Number.isFinite(ne)&&(H&&pe<ne*.9985&&(H=!1),v&&pe>ne*1.0015&&(v=!1)),H&&(y>68||d.close-ee>I*1.6)&&(H=!1),v&&(y<32||ee-d.close>I*1.6)&&(v=!1);const j=H?"LONG":v?"SHORT":"NONE",Le=Number.isFinite(S)&&Number.isFinite(R)?S>R?"BULLISH":S<R?"BEARISH":"NEUTRAL":"NEUTRAL",ie=Math.max(I*1.8,d.close*.0055),ge=Math.max(ie*1.2,d.close*(t.tp1Pct/100)),be=Math.max(ie*2.2,d.close*(t.tp2Pct/100)),we=Math.max(ie*3.5,d.close*(t.tp3Pct/100)),Te=j==="LONG"?d.close+ge:j==="SHORT"?d.close-ge:void 0,_e=j==="LONG"?d.close+be:j==="SHORT"?d.close-be:void 0,Ce=j==="LONG"?d.close+we:j==="SHORT"?d.close-we:void 0,Be=j==="LONG"?d.close-ie:j==="SHORT"?d.close+ie:void 0;j==="LONG"?ae.push({time:C,position:"belowBar",color:"#27cd86",shape:"arrowUp",text:"خرید / BUY"}):j==="SHORT"&&ae.push({time:C,position:"aboveBar",color:"#eb493d",shape:"arrowDown",text:"فروش / SELL"}),he.push({timestamp:d.timestamp,closeTime:d.timestamp+n,trend:Le,signal:j,reason:j!=="NONE"?`KIYA BOT v11 (${t.basisType} HTF×${t.intRes}${t.useDemaAtr?" + DEMA ATR":""})`:"No crossover",price:d.close,atr:I,rsi:y,stopLoss:Be,tp1:Te,tp2:_e,tp3:Ce})}return{outputs:he,closeSeriesAlt:fe,openSeriesAlt:me,demaAtr:le,almaRibbon:oe,markers:ae}}function yt(e,o){const t=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((h,c)=>({dayIndex:c,dayName:h,openedTotal:0,openedWins:0,openedLosses:0,openedWinRate:0,closedTotal:0,closedWins:0,closedLosses:0,closedWinRate:0})),n=new Map;let r=o;const i=new Map,a=new Map;for(const h of e){const c=h.pnlUsd>0,f=new Date(h.entryTime).getUTCDay(),m=new Date(h.exitTime).getUTCDay(),u=t[f];u.openedTotal++,c?u.openedWins++:u.openedLosses++;const b=t[m];b.closedTotal++,c?b.closedWins++:b.closedLosses++;const M=new Date(h.exitTime),F=M.getUTCFullYear(),L=M.getUTCMonth()+1,V=`${F}-${L}`;i.has(F)||i.set(F,Math.max(1,r)),a.has(V)||a.set(V,Math.max(1,r)),n.has(F)||n.set(F,new Map);const E=n.get(F);E.set(L,(E.get(L)??0)+h.pnlUsd),r+=h.pnlUsd}for(const h of t)h.openedWinRate=h.openedTotal>0?Number((h.openedWins/h.openedTotal*100).toFixed(1)):0,h.closedWinRate=h.closedTotal>0?Number((h.closedWins/h.closedTotal*100).toFixed(1)):0;const s=[];for(const[h,c]of[...n.entries()].sort((f,m)=>f[0]-m[0])){const f={};let m=0;for(let b=1;b<=12;b++){const M=c.get(b)??0;m+=M;const F=a.get(`${h}-${b}`)??Math.max(1,o);f[b]=c.has(b)?Number((M/F*100).toFixed(2)):0}const u=i.get(h)??Math.max(1,o);s.push({year:h,months:f,yearPct:Number((m/u*100).toFixed(2))})}return{monthlyBreakdown:s,dayOfWeekStats:t}}function Q(e,o){const l=new Array(e.length).fill(NaN);if(o<=0)return l;let t=0;for(let n=0;n<e.length;n++)t+=e[n]??0,n>=o&&(t-=e[n-o]??0),n>=o-1&&(l[n]=t/o);return l}function Y(e,o){const l=new Array(e.length).fill(NaN);if(o<=0||e.length<o)return l;const t=2/(o+1);let n=0;for(let i=0;i<o;i++)n+=e[i]??0;let r=n/o;l[o-1]=r;for(let i=o;i<e.length;i++)r=((e[i]??r)-r)*t+r,l[i]=r;return l}function Ee(e,o){const l=new Array(e.length).fill(NaN);if(o<=0||e.length<o)return l;const t=1/o;let n=0;for(let i=0;i<o;i++)n+=e[i]??0;let r=n/o;l[o-1]=r;for(let i=o;i<e.length;i++){const a=e[i]??r;r=t*a+(1-t)*r,l[i]=r}return l}function Ft(e,o){const l=new Array(e.length).fill(NaN);if(o<2||e.length<o)return l;const t=Math.max(1,Math.floor(o/2)),n=Math.max(1,Math.round(Math.sqrt(o))),r=re(e,t),i=re(e,o),a=e.map((c,f)=>Number.isFinite(r[f])&&Number.isFinite(i[f])?2*r[f]-i[f]:NaN),s=a.findIndex(c=>Number.isFinite(c));if(s<0)return l;const h=re(a.slice(s),n);for(let c=0;c<h.length;c++)l[s+c]=h[c];return l}function Lt(e){const o=new Array(e.length).fill(NaN);let l=0,t=0,n=-1;for(let r=0;r<e.length;r++){const i=e[r],a=Math.floor(i.timestamp/864e5);a!==n&&(n=a,l=0,t=0);const s=(i.high+i.low+i.close)/3,h=Math.max(1e-4,i.volume);l+=s*h,t+=h,o[r]=t>0?l/t:s}return o}function it(e,o=14){const l=new Array(e.length).fill(NaN);if(e.length<=o)return l;let t=0,n=0;for(let r=1;r<=o;r++){const i=(e[r]??0)-(e[r-1]??0);i>=0?t+=i:n+=Math.abs(i)}t/=o,n/=o,l[o]=n===0?100:100-100/(1+t/n);for(let r=o+1;r<e.length;r++){const i=(e[r]??0)-(e[r-1]??0),a=i>0?i:0,s=i<0?Math.abs(i):0;t=(t*(o-1)+a)/o,n=(n*(o-1)+s)/o,l[r]=n===0?100:100-100/(1+t/n)}return l}function Tt(e,o=12,l=26,t=9){const n=Y(e,o),r=Y(e,l),i=e.map((c,f)=>Number.isFinite(n[f])&&Number.isFinite(r[f])?n[f]-r[f]:NaN),a=i.findIndex(c=>Number.isFinite(c)),s=new Array(e.length).fill(NaN),h=new Array(e.length).fill(NaN);if(a>=0){const c=Y(i.slice(a),t);for(let f=0;f<c.length;f++){const m=a+f;s[m]=c[f],Number.isFinite(s[m])&&Number.isFinite(i[m])&&(h[m]=i[m]-s[m])}}return{line:i,signal:s,histogram:h}}function _t(e,o=14,l=3,t=3){const n=new Array(e.length).fill(NaN);for(let s=o-1;s<e.length;s++){let h=-1/0,c=1/0;for(let m=s-o+1;m<=s;m++)h=Math.max(h,e[m].high),c=Math.min(c,e[m].low);const f=h-c;n[s]=f>0?(e[s].close-c)/f*100:50}const r=n.findIndex(s=>Number.isFinite(s)),i=new Array(e.length).fill(NaN),a=new Array(e.length).fill(NaN);if(r>=0){const s=Q(n.slice(r),l);for(let c=0;c<s.length;c++)i[r+c]=s[c];const h=i.findIndex(c=>Number.isFinite(c));if(h>=0){const c=Q(i.slice(h),t);for(let f=0;f<c.length;f++)a[h+f]=c[f]}}return{k:i,d:a}}function Ct(e,o=14,l=14,t=3,n=3){const r=it(e,o),i=new Array(e.length).fill(NaN);for(let c=l-1;c<e.length;c++){let f=-1/0,m=1/0,u=!0;for(let b=c-l+1;b<=c;b++){if(!Number.isFinite(r[b])){u=!1;break}f=Math.max(f,r[b]),m=Math.min(m,r[b])}if(u){const b=f-m;i[c]=b>0?(r[c]-m)/b*100:50}}const a=i.findIndex(c=>Number.isFinite(c)),s=new Array(e.length).fill(NaN),h=new Array(e.length).fill(NaN);if(a>=0){const c=Q(i.slice(a),t);for(let m=0;m<c.length;m++)s[a+m]=c[m];const f=s.findIndex(m=>Number.isFinite(m));if(f>=0){const m=Q(s.slice(f),n);for(let u=0;u<m.length;u++)h[f+u]=m[u]}}return{k:s,d:h}}function Re(e,o=14){const l=new Array(e.length).fill(NaN);if(e.length<=o)return l;const t=new Array(e.length).fill(0);for(let i=0;i<e.length;i++){const a=e[i];if(i===0)t[i]=a.high-a.low;else{const s=e[i-1].close;t[i]=Math.max(a.high-a.low,Math.abs(a.high-s),Math.abs(a.low-s))}}let n=0;for(let i=1;i<=o;i++)n+=t[i]??0;let r=n/o;l[o]=r;for(let i=o+1;i<e.length;i++)r=(r*(o-1)+(t[i]??0))/o,l[i]=r;return l}function Bt(e,o=14,l=14){const t=e.length,n=new Array(t).fill(NaN),r=new Array(t).fill(NaN),i=new Array(t).fill(NaN);if(t<=o*2)return{adx:i,plusDI:n,minusDI:r};const a=new Array(t).fill(0),s=new Array(t).fill(0),h=new Array(t).fill(0);for(let M=1;M<t;M++){const F=e[M],L=e[M-1];a[M]=Math.max(F.high-F.low,Math.abs(F.high-L.close),Math.abs(F.low-L.close));const V=F.high-L.high,E=L.low-F.low;s[M]=V>E&&V>0?V:0,h[M]=E>V&&E>0?E:0}const c=Ee(a.slice(1),o),f=Ee(s.slice(1),o),m=Ee(h.slice(1),o),u=new Array(t).fill(NaN);for(let M=1;M<t;M++){const F=c[M-1],L=f[M-1],V=m[M-1];if(Number.isFinite(F)&&F>0&&Number.isFinite(L)&&Number.isFinite(V)){const E=100*L/F,U=100*V/F;n[M]=E,r[M]=U;const W=E+U;u[M]=W>0?100*Math.abs(E-U)/W:0}}const b=u.findIndex(M=>Number.isFinite(M));if(b>=0){const M=Ee(u.slice(b),l);for(let F=0;F<M.length;F++)i[b+F]=M[F]}return{adx:i,plusDI:n,minusDI:r}}function bt(e,o=20,l=2){const t=Q(e,o),n=new Array(e.length).fill(NaN),r=new Array(e.length).fill(NaN);for(let i=o-1;i<e.length;i++){const a=t[i];let s=0;for(let c=i-o+1;c<=i;c++){const f=(e[c]??a)-a;s+=f*f}const h=Math.sqrt(s/o);n[i]=a+l*h,r[i]=a-l*h}return{upper:n,mid:t,lower:r}}function Pt(e,o=20,l=1.5,t=10){const n=e.map(h=>h.close),r=Y(n,o),i=Re(e,t),a=e.map((h,c)=>Number.isFinite(r[c])&&Number.isFinite(i[c])?r[c]+l*i[c]:NaN),s=e.map((h,c)=>Number.isFinite(r[c])&&Number.isFinite(i[c])?r[c]-l*i[c]:NaN);return{upper:a,mid:r,lower:s}}function Et(e,o=20){const l=new Array(e.length).fill(NaN),t=new Array(e.length).fill(NaN),n=new Array(e.length).fill(NaN);for(let r=o-1;r<e.length;r++){let i=-1/0,a=1/0;for(let s=r-o+1;s<=r;s++)i=Math.max(i,e[s].high),a=Math.min(a,e[s].low);l[r]=i,t[r]=a,n[r]=(i+a)/2}return{upper:l,mid:n,lower:t}}function Rt(e,o=3,l=10){const t=e.length,n=new Array(t).fill(NaN),r=new Array(t).fill(1),i=Re(e,l);let a=NaN,s=NaN,h=1;for(let c=0;c<t;c++){if(!Number.isFinite(i[c]))continue;const f=e[c],m=(f.high+f.low)/2,u=m+o*i[c],b=m-o*i[c];if(!Number.isFinite(a)||!Number.isFinite(s))a=u,s=b,h=f.close>=m?1:-1;else{const M=e[c-1].close;s=b>s||M<s?b:s,a=u<a||M>a?u:a,h===1&&f.close<s?h=-1:h===-1&&f.close>a&&(h=1)}r[c]=h,n[c]=h===1?s:a}return{line:n,direction:r}}function Vt(e,o=9,l=26,t=52){const n=(h,c)=>{if(h<c-1)return NaN;let f=-1/0,m=1/0;for(let u=h-c+1;u<=h;u++)f=Math.max(f,e[u].high),m=Math.min(m,e[u].low);return(f+m)/2},r=e.map((h,c)=>n(c,o)),i=e.map((h,c)=>n(c,l)),a=e.map((h,c)=>Number.isFinite(r[c])&&Number.isFinite(i[c])?(r[c]+i[c])/2:NaN),s=e.map((h,c)=>n(c,t));return{tenkan:r,kijun:i,spanA:a,spanB:s}}function Dt(e,o=20){const l=e.map(r=>(r.high+r.low+r.close)/3),t=Q(l,o),n=new Array(e.length).fill(NaN);for(let r=o-1;r<e.length;r++){const i=t[r];let a=0;for(let h=r-o+1;h<=r;h++)a+=Math.abs(l[h]-i);const s=a/o;n[r]=s>0?(l[r]-i)/(.015*s):0}return n}function vt(e,o=14){const l=new Array(e.length).fill(NaN);if(e.length<=o)return l;const t=e.map(n=>(n.high+n.low+n.close)/3);for(let n=o;n<e.length;n++){let r=0,i=0;for(let a=n-o+1;a<=n;a++){const s=t[a]*Math.max(1e-4,e[a].volume);t[a]>t[a-1]?r+=s:t[a]<t[a-1]&&(i+=s)}i===0?l[n]=100:l[n]=100-100/(1+r/i)}return l}function kt(e){const o=new Array(e.length).fill(0);for(let l=1;l<e.length;l++){const t=e[l],n=e[l-1];t.close>n.close?o[l]=o[l-1]+t.volume:t.close<n.close?o[l]=o[l-1]-t.volume:o[l]=o[l-1]}return o}function It(e,o=.02,l=.2){const t=e.length,n=new Array(t).fill(NaN);if(t<3)return n;let r=e[1].close>=e[0].close,i=o,a=r?e[1].high:e[1].low,s=r?e[0].low:e[0].high;n[1]=s;for(let h=2;h<t;h++){const c=e[h];s=s+i*(a-s),r?(s=Math.min(s,e[h-1].low,e[h-2].low),c.low<s?(r=!1,s=a,a=c.low,i=o):c.high>a&&(a=c.high,i=Math.min(l,i+o))):(s=Math.max(s,e[h-1].high,e[h-2].high),c.high>s?(r=!0,s=a,a=c.high,i=o):c.low<a&&(a=c.low,i=Math.min(l,i+o))),n[h]=s}return n}function Ut(e,o=14){const l=new Array(e.length).fill(NaN);for(let t=o-1;t<e.length;t++){let n=-1/0,r=1/0;for(let a=t-o+1;a<=t;a++)n=Math.max(n,e[a].high),r=Math.min(r,e[a].low);const i=n-r;l[t]=i>0?(n-e[t].close)/i*-100:-50}return l}function Wt(e,o=9){const l=new Array(e.length).fill(NaN);for(let t=o;t<e.length;t++){const n=e[t-o]??0;l[t]=n!==0?((e[t]??0)-n)/n*100:0}return l}function Ht(e,o,l){const t=(e+o+l)/3,n=2*t-o,r=2*t-e,i=t+(e-o),a=t-(e-o),s=e+2*(t-o),h=o-2*(e-t);return{pp:t,r1:n,r2:i,r3:s,s1:r,s2:a,s3:h}}function jt(e,o=3,l=2){var a,s;const t=new Array(e.length).fill(NaN),n=new Array(e.length).fill(NaN);let r=NaN,i=NaN;for(let h=o+l;h<e.length;h++){const c=h-l,f=e[c];let m=!0,u=!0;for(let b=c-o;b<=h;b++)b!==c&&((((a=e[b])==null?void 0:a.high)??-1/0)>=f.high&&(m=!1),(((s=e[b])==null?void 0:s.low)??1/0)<=f.low&&(u=!1));m&&(r=f.high),u&&(i=f.low),t[h]=r,n[h]=i}return{confirmedHighs:t,confirmedLows:n}}const wt=new Map;function $t(e){return wt.get(e)}const qt=[{id:"pine_smc_orderblocks_hud",nameFa:"Pine v5: اسمارت مانی (SMC Order Blocks + FVG + Box/Label/Line/Table)",nameEn:"Pine v5: SMC Order Blocks + FVG + Full TV Graphics",descriptionFa:"نمونه کامل Pine Script v5 با رسم باکس‌های Order Block و FVG، خطوط BOS، لیبل‌ها و جدول HUD زنده روی چارت.",descriptionEn:"Full TradingView Pine v5 showcase using box.new, line.new, label.new, table.new, pivot structure & fill clouds.",language:"pine",category:"Smart Money v5",code:`//@version=5
strategy("SMC Order Blocks + FVG + TV HUD", overlay=true)

swingLen = input.int(5, title="Swing Pivot Length")
emaFast = ta.ema(close, 21)
emaSlow = ta.ema(close, 55)
rsiVal = ta.rsi(close, 14)
atrVal = ta.atr(14)

pFast = plot(emaFast, title="EMA 21", color=color.aqua, linewidth=2)
pSlow = plot(emaSlow, title="EMA 55", color=color.orange, linewidth=2)
fill(pFast, pSlow, color=emaFast >= emaSlow ? color.new(color.green, 84) : color.new(color.red, 84))

ph = ta.pivothigh(high, swingLen, swingLen)
pl = ta.pivotlow(low, swingLen, swingLen)

var float lastSwingHigh = na
var float lastSwingLow = na
var box bullOb = na
var box bearOb = na

if not na(ph)
    lastSwingHigh := ph
    label.new(bar_index - swingLen, ph, text="SH", style=label.style_label_down, color=color.new(color.red, 20), textcolor=color.white)

if not na(pl)
    lastSwingLow := pl
    label.new(bar_index - swingLen, pl, text="SL", style=label.style_label_up, color=color.new(color.green, 20), textcolor=color.white)

bullFvg = low > high[2] and (low - high[2]) > atrVal * 0.25
bearFvg = high < low[2] and (low[2] - high) > atrVal * 0.25

if bullFvg
    box.new(left=bar_index - 2, top=low, right=bar_index + 10, bottom=high[2], border_color=color.new(color.lime, 40), bgcolor=color.new(color.lime, 86), text="FVG+")

if bearFvg
    box.new(left=bar_index - 2, top=low[2], right=bar_index + 10, bottom=high, border_color=color.new(color.rose, 40), bgcolor=color.new(color.rose, 86), text="FVG-")

bosBull = not na(lastSwingHigh) and ta.crossover(close, lastSwingHigh)
bosBear = not na(lastSwingLow) and ta.crossunder(close, lastSwingLow)

if bosBull
    line.new(bar_index - 8, lastSwingHigh, bar_index + 2, lastSwingHigh, color=color.lime, style=line.style_dashed, width=2)
    label.new(bar_index, high + atrVal * 0.4, text="BOS ▲", style=label.style_label_down, color=color.lime, textcolor=color.black)
    bullOb := box.new(left=bar_index - 3, top=high[2], right=bar_index + 14, bottom=low[2], border_color=color.aqua, bgcolor=color.new(color.aqua, 84), text="Bull OB")

if bosBear
    line.new(bar_index - 8, lastSwingLow, bar_index + 2, lastSwingLow, color=color.red, style=line.style_dashed, width=2)
    label.new(bar_index, low - atrVal * 0.4, text="BOS ▼", style=label.style_label_up, color=color.red, textcolor=color.white)
    bearOb := box.new(left=bar_index - 3, top=high[2], right=bar_index + 14, bottom=low[2], border_color=color.orange, bgcolor=color.new(color.orange, 84), text="Bear OB")

var table hud = table.new(position.top_right, 2, 4, bgcolor=color.new(color.black, 20), border_color=color.new(color.aqua, 60))
if barstate.islast
    table.cell(hud, 0, 0, "Dollarino SMC v5", text_color=color.aqua, bgcolor=color.new(color.blue, 65))
    table.cell(hud, 1, 0, "LIVE", text_color=color.lime, bgcolor=color.new(color.green, 75))
    table.cell(hud, 0, 1, "Trend EMA", text_color=color.silver)
    table.cell(hud, 1, 1, emaFast >= emaSlow ? "BULLISH" : "BEARISH", text_color=emaFast >= emaSlow ? color.lime : color.red)
    table.cell(hud, 0, 2, "RSI (14)", text_color=color.silver)
    table.cell(hud, 1, 2, str.tostring(rsiVal, "#.##"), text_color=color.yellow)
    table.cell(hud, 0, 3, "ATR (14)", text_color=color.silver)
    table.cell(hud, 1, 3, str.tostring(atrVal, "#.##"), text_color=color.white)

longCond = bosBull or (ta.crossover(emaFast, emaSlow) and rsiVal > 45)
shortCond = bosBear or (ta.crossunder(emaFast, emaSlow) and rsiVal < 55)
strategy.entry("SMC Long", strategy.long, when=longCond)
strategy.entry("SMC Short", strategy.short, when=shortCond)
`},{id:"pine_ema_rsi_momentum",nameFa:"Pine v5: تقاطع EMA 9/21 + ابر رنگی + RSI",nameEn:"Pine v5: EMA 9/21 Cross + Cloud Fill + RSI",descriptionFa:"اسکریپت استاندارد TradingView با رسم ابر EMA، رنگ پس‌زمینه روند و فیلتر مومنتوم RSI.",descriptionEn:"TradingView Pine v5 script plotting dual EMAs with trend fill cloud and RSI momentum confirmation.",language:"pine",category:"Trend Momentum",code:`//@version=5
strategy("Dollarino EMA 9/21 + RSI Momentum", overlay=true)

fastLen = input.int(9, title="Fast EMA")
slowLen = input.int(21, title="Slow EMA")
rsiLen = input.int(14, title="RSI Length")

emaFast = ta.ema(close, fastLen)
emaSlow = ta.ema(close, slowLen)
rsiVal = ta.rsi(close, rsiLen)

p1 = plot(emaFast, title="EMA 9", color=color.aqua, linewidth=2)
p2 = plot(emaSlow, title="EMA 21", color=color.yellow, linewidth=2)
fill(p1, p2, color=emaFast >= emaSlow ? color.new(color.aqua, 86) : color.new(color.red, 86))

longCond = ta.crossover(emaFast, emaSlow) and rsiVal > 48
shortCond = ta.crossunder(emaFast, emaSlow) and rsiVal < 52

bgcolor(longCond ? color.new(color.green, 82) : shortCond ? color.new(color.red, 82) : na)

strategy.entry("Long", strategy.long, when=longCond)
strategy.entry("Short", strategy.short, when=shortCond)
`},{id:"pine_bb_mean_reversion",nameFa:"Pine v5: برگشت از باندهای بولینگر + پرکردن کانال",nameEn:"Pine v5: Bollinger Mean Reversion + Channel Fill",descriptionFa:"شناسایی اشباع خرید و فروش روی باند بولینگر ۲۰ با رنگ‌آمیزی کانال و فیلتر RSI.",descriptionEn:"Mean-reversion entries at Bollinger Bands extremes with shaded band fill and RSI 14.",language:"pine",category:"Mean Reversion",code:`//@version=5
strategy("Bollinger + RSI Reversal", overlay=true)

len = input.int(20, title="BB Period")
mult = input.float(2.0, title="Multiplier")
[bbMid, bbUpper, bbLower] = ta.bb(close, len, mult)
rsiVal = ta.rsi(close, 14)

pU = plot(bbUpper, title="BB Upper", color=color.red)
pM = plot(bbMid, title="BB Basis", color=color.blue)
pL = plot(bbLower, title="BB Lower", color=color.green)
fill(pU, pL, color=color.new(color.blue, 90))

longCond = ta.crossover(close, bbLower) and rsiVal < 40
shortCond = ta.crossunder(close, bbUpper) and rsiVal > 60

strategy.entry("BB Long", strategy.long, when=longCond)
strategy.entry("BB Short", strategy.short, when=shortCond)
`},{id:"pine_supertrend_breakout",nameFa:"Pine v5: سوپرترند ATR + فیلتر تایم‌فریم بالاتر (MTF)",nameEn:"Pine v5: SuperTrend ATR + MTF EMA 200",descriptionFa:"تشخیص تغییر روند قطعی با سوپرترند و همسو کردن معاملات با request.security روی تایم‌فریم ۱ ساعته.",descriptionEn:"Captures SuperTrend flips filtered by higher-timeframe request.security EMA.",language:"pine",category:"Trend Following",code:`//@version=5
strategy("SuperTrend ATR + MTF EMA", overlay=true)

[stLine, stDir] = ta.supertrend(3.0, 10)
htfEma = request.security(syminfo.tickerid, "60", ta.ema(close, 50))

plot(stLine, title="SuperTrend", color=stDir > 0 ? color.lime : color.red, linewidth=2)
plot(htfEma, title="1H EMA 50", color=color.orange, linewidth=2)

longCond = stDir > 0 and stDir[1] < 0 and close > htfEma
shortCond = stDir < 0 and stDir[1] > 0 and close < htfEma

strategy.entry("ST Long", strategy.long, when=longCond)
strategy.entry("ST Short", strategy.short, when=shortCond)
`},{id:"py_dorna_ema_pullback",nameFa:"Python: ربات روند EMA + ATR (سبک کوانت)",nameEn:"Python: Quant EMA Pullback + Bollinger",descriptionFa:"کد پایتون با ساختار Pandas-TA برای شکار پولبک روند و رسم خطوط روی چارت.",descriptionEn:"Pandas-style Python strategy computing EMAs and RSI with live chart overlays.",language:"python",category:"Python Quant",code:`# title: Python Quant EMA Pullback
import pandas as pd

def generate_signals(df):
    df['ema_fast'] = df['close'].ewm(span=12).mean()
    df['ema_slow'] = df['close'].ewm(span=26).mean()
    df['ema_trend'] = df['close'].ewm(span=100).mean()
    df['rsi'] = ta.rsi(df['close'], 14)

    plot("EMA 12", df['ema_fast'], "#38e1ff")
    plot("EMA 26", df['ema_slow'], "#e8c15a")
    plot("EMA 100", df['ema_trend'], "#a855f7")

    long_cond = crossover(df['ema_fast'], df['ema_slow']) & (df['close'] > df['ema_trend']) & (df['rsi'] > 45)
    short_cond = crossunder(df['ema_fast'], df['ema_slow']) & (df['close'] < df['ema_trend']) & (df['rsi'] < 55)

    df.loc[long_cond, 'signal'] = 1
    df.loc[short_cond, 'signal'] = -1
    return df
`},{id:"py_rsi_bb_scalper",nameFa:"Python: اسکلپر بولینگر و RSI",nameEn:"Python: Bollinger + RSI Scalper",descriptionFa:"اسکریپت پایتون برای شکار بازگشت قیمت از لبه‌های بولینگر در تایم‌فریم‌های سریع.",descriptionEn:"Fast Bollinger Band + RSI reversion Python bot.",language:"python",category:"Python Scalper",code:`# title: Python Bollinger & RSI Scalper
def generate_signals(df):
    bb_mid, bb_upper, bb_lower = ta.bbands(df['close'], 20, 2.0)
    df['rsi'] = ta.rsi(df['close'], 14)

    plot("BB Upper", bb_upper, "#ff4d6d")
    plot("BB Mid", bb_mid, "#2b74ff")
    plot("BB Lower", bb_lower, "#10d9a3")

    df.loc[(df['close'] < bb_lower) & (df['rsi'] < 35), 'signal'] = 1
    df.loc[(df['close'] > bb_upper) & (df['rsi'] > 65), 'signal'] = -1
    return df
`},{id:"py_donchian_breakout",nameFa:"Python: شکست کانال دونچیان (Breakout)",nameEn:"Python: Donchian Channel Breakout",descriptionFa:"استراتژی شکست سقف و کف ۲۰ کندل اخیر برای موج‌سواری روندهای قدرتمند.",descriptionEn:"Classic Turtle-style 20-bar Donchian high/low breakout Python strategy.",language:"python",category:"Breakout",code:`# title: Python Donchian Channel Breakout
def generate_signals(df):
    df['upper_ch'] = df['high'].rolling(20).max().shift(1)
    df['lower_ch'] = df['low'].rolling(20).min().shift(1)
    df['mid_ch'] = (df['upper_ch'] + df['lower_ch']) / 2

    plot("Donchian High", df['upper_ch'], "#10d9a3")
    plot("Donchian Low", df['lower_ch'], "#ff4d6d")

    df.loc[df['close'] > df['upper_ch'], 'signal'] = 1
    df.loc[df['close'] < df['lower_ch'], 'signal'] = -1
    return df
`},{id:"pine6_ichimoku_cloud",nameFa:"Pine v6: ابر ایچیموکو کامل + فیل رنگی + سیگنال کومو",nameEn:"Pine v6: Full Ichimoku Cloud + Kumo Twist Signals",descriptionFa:"اسکریپت کامل Pine Script v6 برای رسم تنکان‌سن، کیجون‌سن و ابر سبز/قرمز کومو با ورود در شکست ابر.",descriptionEn:"Pine Script v6 Ichimoku Cloud with Tenkan, Kijun, dynamic Kumo fill, and cloud breakout signals.",language:"pine",category:"Pine v6 Pro",code:`//@version=6
strategy("Ichimoku Cloud Breakout v6", overlay=true)

convLen = input.int(9, title="Tenkan-sen")
baseLen = input.int(26, title="Kijun-sen")
spanBLen = input.int(52, title="Senkou Span B")

tenkan = math.avg(ta.lowest(low, convLen), ta.highest(high, convLen))
kijun = math.avg(ta.lowest(low, baseLen), ta.highest(high, baseLen))
spanA = math.avg(tenkan, kijun)
spanB = math.avg(ta.lowest(low, spanBLen), ta.highest(high, spanBLen))

plot(tenkan, title="Tenkan-sen", color=color.aqua, linewidth=1)
plot(kijun, title="Kijun-sen", color=color.orange, linewidth=2)
pA = plot(spanA, title="Senkou A", color=color.new(color.green, 30), linewidth=1)
pB = plot(spanB, title="Senkou B", color=color.new(color.red, 30), linewidth=1)
fill(pA, pB, color=spanA >= spanB ? color.new(color.green, 80) : color.new(color.red, 80))

bullCloud = ta.crossover(tenkan, kijun) and close > math.max(spanA, spanB)
bearCloud = ta.crossunder(tenkan, kijun) and close < math.min(spanA, spanB)

if bullCloud
    label.new(bar_index, low, text="KUMO ▲", style=label.style_label_up, color=color.green, textcolor=color.white)
    log.info("Bullish Ichimoku Breakout @ {0}", close)
if bearCloud
    label.new(bar_index, high, text="KUMO ▼", style=label.style_label_down, color=color.red, textcolor=color.white)
    log.info("Bearish Ichimoku Breakout @ {0}", close)

strategy.entry("Ichimoku Long", strategy.long, when=bullCloud)
strategy.entry("Ichimoku Short", strategy.short, when=bearCloud)
`},{id:"pine6_vwap_bands",nameFa:"Pine v6: باندهای VWAP ± انحراف معیار + اسکلپ",nameEn:"Pine v6: VWAP ± StdDev Bands & Mean Reversion",descriptionFa:"اندیکاتور و استراتژی VWAP با باندهای ۱σ و ۲σ برای تشخیص نقاط اکسترمم و اسکلپ.",descriptionEn:"Pine v6 VWAP with 1-sigma and 2-sigma deviation bands and reversion alerts.",language:"pine",category:"Pine v6 Pro",code:`//@version=6
strategy("VWAP Deviation Bands v6", overlay=true)

mult = input.float(2.0, title="Band Multiplier")
vwapVal = ta.vwap(hlc3)
dev = ta.stdev(close, 20) * mult
upperBand = vwapVal + dev
lowerBand = vwapVal - dev

pV = plot(vwapVal, title="VWAP", color=color.yellow, linewidth=2)
pU = plot(upperBand, title="VWAP +2σ", color=color.new(color.red, 20), linewidth=1)
pL = plot(lowerBand, title="VWAP -2σ", color=color.new(color.lime, 20), linewidth=1)
fill(pV, pU, color=color.new(color.red, 90))
fill(pV, pL, color=color.new(color.green, 90))

rsiVal = ta.rsi(close, 14)
longSig = ta.crossover(close, lowerBand) and rsiVal < 42
shortSig = ta.crossunder(close, upperBand) and rsiVal > 58

strategy.entry("VWAP Long", strategy.long, when=longSig)
strategy.entry("VWAP Short", strategy.short, when=shortSig)
`},{id:"pine6_atr_trailing_stop",nameFa:"Pine v6: تریلینگ استاپ ATR پویا + var History",nameEn:"Pine v6: Dynamic ATR Trailing Stop (Stateful var)",descriptionFa:"اسکریپت پیشرفته Pine v6 با حافظه تاریخی کندل‌های قبل برای دنبال کردن روند با تریلینگ استاپ ATR.",descriptionEn:"Stateful Pine v6 ATR trailing stop using var historical tracking and trend flip barcolors.",language:"pine",category:"Pine v6 Pro",code:`//@version=6
strategy("ATR Trailing Stop Engine v6", overlay=true)

atrLen = input.int(14, title="ATR Length")
atrMult = input.float(2.5, title="Multiplier")

xAtr = ta.atr(atrLen) * atrMult
var float trail = na
var int dir = 1

prevTrail = nz(trail[1], close)
if close > prevTrail and close[1] > prevTrail
    trail := math.max(prevTrail, close - xAtr)
else if close < prevTrail and close[1] < prevTrail
    trail := math.min(prevTrail, close + xAtr)
else
    trail := close > prevTrail ? close - xAtr : close + xAtr

dir := close > trail ? 1 : -1

plot(trail, title="ATR Trail", color=dir > 0 ? color.lime : color.red, linewidth=2)
barcolor(dir > 0 ? color.new(color.lime, 25) : color.new(color.red, 25))

bullFlip = dir == 1 and dir[1] == -1
bearFlip = dir == -1 and dir[1] == 1

if bullFlip
    log.info("ATR Trail Flip LONG @ {0}", close)
if bearFlip
    log.warning("ATR Trail Flip SHORT @ {0}", close)

strategy.entry("Trail Long", strategy.long, when=bullFlip)
strategy.entry("Trail Short", strategy.short, when=bearFlip)
`},{id:"pine6_polyline_zigzag",nameFa:"Pine v6: زیگزاگ Polyline + خطوط پیوت حمایت و مقاومت",nameEn:"Pine v6: Polyline ZigZag + Auto Pivot Levels",descriptionFa:"استفاده از chart.point و polyline.new (ویژگی اختصاصی Pine v6) برای اتصال سقف‌ها و کف‌های بازار.",descriptionEn:"Pine Script v6 showcase using UDTs, arrays, chart.point.from_index, and polyline.new.",language:"pine",category:"Pine v6 Pro",code:`//@version=6
indicator("Polyline ZigZag & Pivot SR v6", overlay=true)

leftBars = input.int(6, title="Pivot Left")
rightBars = input.int(6, title="Pivot Right")

ph = ta.pivothigh(high, leftBars, rightBars)
pl = ta.pivotlow(low, leftBars, rightBars)

var pts = array.new<chart.point>()

if not na(ph)
    pts.push(chart.point.from_index(bar_index - rightBars, ph))
    line.new(bar_index - rightBars, ph, bar_index + 8, ph, color=color.new(color.red, 35), style=line.style_dotted)

if not na(pl)
    pts.push(chart.point.from_index(bar_index - rightBars, pl))
    line.new(bar_index - rightBars, pl, bar_index + 8, pl, color=color.new(color.lime, 35), style=line.style_dotted)

if barstate.islast and pts.size() >= 2
    polyline.new(pts, curved=false, closed=false, line_color=color.aqua, line_width=2)

plot(ta.kama(close, 14), title="KAMA (14)", color=color.yellow, linewidth=2)
`},{id:"pine6_macd_subpane",nameFa:"Pine v6: اسیلاتور MACD + RSI (پنل مجزا پایین چارت)",nameEn:"Pine v6: Dual Momentum Oscillator (Sub-Pane)",descriptionFa:"رسم اسیلاتور مستقل در پنجره مجزای پایین چارت (overlay=false) با هیستوگرام دو رنگ و خط صفر.",descriptionEn:"Sub-pane oscillator indicator (overlay=false) with MACD histogram, signal line, and hline thresholds.",language:"pine",category:"Oscillator v6",code:`//@version=6
strategy("MACD + TSI Sub-Pane v6", overlay=false)

[macdLine, sigLine, hist] = ta.macd(close, 12, 26, 9)
tsiVal = ta.tsi(close, 13, 25)

hline(0, title="Zero Line", color=color.gray, linestyle=hline.style_dashed)
plot(hist, title="MACD Hist", color=hist >= 0 ? color.lime : color.red, style=plot.style_histogram)
plot(macdLine, title="MACD", color=color.aqua, linewidth=2)
plot(sigLine, title="Signal", color=color.orange, linewidth=2)

longCond = ta.crossover(macdLine, sigLine) and tsiVal > -10
shortCond = ta.crossunder(macdLine, sigLine) and tsiVal < 10

strategy.entry("MACD Long", strategy.long, when=longCond)
strategy.entry("MACD Short", strategy.short, when=shortCond)
`},{id:"pine6_udt_dashboard",nameFa:"Pine v6: داشبورد چندتایم‌فریمی با Enum و Method",nameEn:"Pine v6: Multi-TF Matrix Dashboard (UDT + Enum + Method)",descriptionFa:"مثال مدرن Pine v6 با استفاده از type، enum، method و جدول تحلیلی همزمان روی ۳ تایم‌فریم.",descriptionEn:"Modern Pine v6 script demonstrating enum, UDT type/method, and MTF table HUD.",language:"pine",category:"Pine v6 Pro",code:`//@version=6
indicator("Multi-TF Trend Matrix v6", overlay=true)

enum Bias
    BULL = "BULLISH"
    BEAR = "BEARISH"

type TrendMetric
    string tfLabel
    float emaVal
    float rsiVal

method isBullish(TrendMetric self, float px) =>
    px > self.emaVal and self.rsiVal > 50

ema50 = ta.ema(close, 50)
ema200 = ta.ema(close, 200)
rsi14 = ta.rsi(close, 14)

htf1h = request.security(syminfo.tickerid, "60", ta.ema(close, 50))
htf4h = request.security(syminfo.tickerid, "240", ta.ema(close, 50))

plot(ema50, title="EMA 50", color=color.aqua, linewidth=2)
plot(ema200, title="EMA 200", color=color.purple, linewidth=2)
plot(htf4h, title="4H EMA 50", color=color.orange, linewidth=2)

var table panel = table.new(position.top_right, 2, 4, bgcolor=color.new(color.black, 18), border_color=color.aqua)
if barstate.islast
    mCur = TrendMetric.new(timeframe.period, ema50, rsi14)
    table.cell(panel, 0, 0, "MTF Matrix v6", text_color=color.aqua, bgcolor=color.new(color.blue, 60))
    table.cell(panel, 1, 0, mCur.isBullish(close) ? Bias.BULL : Bias.BEAR, text_color=mCur.isBullish(close) ? color.lime : color.red)
    table.cell(panel, 0, 1, "1H EMA 50", text_color=color.silver)
    table.cell(panel, 1, 1, close > htf1h ? "ABOVE" : "BELOW", text_color=close > htf1h ? color.lime : color.red)
    table.cell(panel, 0, 2, "4H EMA 50", text_color=color.silver)
    table.cell(panel, 1, 2, close > htf4h ? "ABOVE" : "BELOW", text_color=close > htf4h ? color.lime : color.red)
    table.cell(panel, 0, 3, "RSI (14)", text_color=color.silver)
    table.cell(panel, 1, 3, str.tostring(rsi14, "#.##"), text_color=color.yellow)
`}];function et(e){return e==="dotted"?Ie.Dotted:e==="dashed"?Ie.Dashed:Ie.Solid}function Ue(e){if(e==="dashed")return"6 4";if(e==="dotted")return"2 3"}function xt(e){switch(e){case"top_left":return"top-2.5 left-2.5";case"bottom_left":return"bottom-8 left-2.5";case"bottom_right":return"bottom-8 right-16";case"top_center":return"top-2.5 left-1/2 -translate-x-1/2";case"bottom_center":return"bottom-8 left-1/2 -translate-x-1/2";case"middle_left":return"top-1/2 -translate-y-1/2 left-2.5";case"middle_right":return"top-1/2 -translate-y-1/2 right-16";default:return"top-2.5 right-16"}}function Gt({candles:e,levels:o,overlays:l,kbosOverlays:t,customOverlays:n,showVolume:r=!0,height:i=420}){var ye,he,fe,me,ae,de,ue,w;const a=X.useRef(null),s=X.useRef(null),h=X.useRef(null),c=X.useRef(null),[f,m]=X.useState(()=>document.documentElement.classList.contains("theme-light")),[u,b]=X.useState(!0),[M,F]=X.useState(!0),[L,V]=X.useState(!0),[E,U]=X.useState(!1),[W,le]=X.useState(!0),[oe,Ve]=X.useState(!0),[ce,De]=X.useState(!0),ve=!!(W&&((ye=n==null?void 0:n.plots)!=null&&ye.some(d=>d.overlay===!1&&d.points.length)));X.useEffect(()=>{const d=new MutationObserver(()=>{m(document.documentElement.classList.contains("theme-light"))});return d.observe(document.documentElement,{attributes:!0,attributeFilter:["class"]}),()=>d.disconnect()},[]),X.useEffect(()=>{var ge,be,we,Te,_e,Ce,Be,D,z,se,xe,We,He,je,$e,qe,Ge,Ke,ze,Ye,Ze,Xe;const d=a.current;if(!d)return;const C=p=>{const g=new Map;for(const A of p){const k=Number(A.time);Number.isFinite(k)&&g.set(k,A)}return Array.from(g.entries()).sort((A,k)=>A[0]-k[0]).map(([,A])=>A)},S=Qe(d,{width:Math.max(220,d.clientWidth||320),height:i,layout:{background:{type:Je.Solid,color:f?"#ffffff":"#060c1c"},textColor:f?"#4b6491":"#96a9cf"},grid:{vertLines:{color:f?"rgba(12, 68, 200, 0.06)":"rgba(120, 165, 255, 0.06)"},horzLines:{color:f?"rgba(12, 68, 200, 0.06)":"rgba(120, 165, 255, 0.06)"}},crosshair:{mode:1},timeScale:{timeVisible:!0,borderColor:f?"rgba(12, 68, 200, 0.14)":"rgba(120, 165, 255, 0.14)"},rightPriceScale:{borderColor:f?"rgba(12, 68, 200, 0.14)":"rgba(120, 165, 255, 0.14)",scaleMargins:{top:.08,bottom:r?.2:.08}}});c.current=S;const R=((ge=e[e.length-1])==null?void 0:ge.close)??(o==null?void 0:o.entry)??0,q=R>0?rt(R):2,B=S.addCandlestickSeries({upColor:"#10D856",downColor:"#f43f5e",borderUpColor:"#10D856",borderDownColor:"#f43f5e",wickUpColor:"#10D856",wickDownColor:"#f43f5e",priceFormat:{type:"price",precision:q,minMove:Number((10**-q).toFixed(q))}}),I=new Map;if(W&&((be=n==null?void 0:n.barcolors)!=null&&be.length))for(const p of n.barcolors)p.color&&I.set(p.time,p.color);let y=[];if(e.length>0){if(y=C(e.map(p=>({time:Math.floor(p.timestamp/1e3),open:p.open,high:p.high,low:p.low,close:p.close,volume:p.volume}))),B.setData(y.map(({time:p,open:g,high:A,low:k,close:G})=>{const K=I.get(Number(p));return K?{time:p,open:g,high:A,low:k,close:G,color:K,borderColor:K,wickColor:K}:{time:p,open:g,high:A,low:k,close:G}})),r){const p=S.addHistogramSeries({priceFormat:{type:"volume"},priceScaleId:""});p.priceScale().applyOptions({scaleMargins:{top:.84,bottom:0}}),p.setData(y.map(g=>({time:g.time,value:g.volume,color:g.close>=g.open?"rgba(16, 216, 86, 0.24)":"rgba(244, 63, 94, 0.24)"})))}if(ce&&(W&&((we=n==null?void 0:n.markers)!=null&&we.length)||(Te=t==null?void 0:t.markers)!=null&&Te.length)){const p=W&&((_e=n==null?void 0:n.markers)!=null&&_e.length)?n.markers:(t==null?void 0:t.markers)??[],g=C(p.map(T=>({time:T.time,position:T.position,color:T.color,shape:T.shape,text:T.text.includes("BUY")?"BUY":T.text.includes("SELL")?"SELL":T.text.slice(0,10)}))),A=y.length>=2?Math.max(60,Number(y[1].time)-Number(y[0].time)):900,k=Number(((Ce=y[0])==null?void 0:Ce.time)??0),G=Number(((Be=y[y.length-1])==null?void 0:Be.time)??0),K=Math.max(0,G-k),x=Math.max(A*10,Math.floor(K/12)),N=[];for(const T of g){const _=N[N.length-1];!_||Number(T.time)-Number(_.time)>=x?N.push(T):N[N.length-1]=T}B.setMarkers(N)}S.timeScale().fitContent()}if(W&&((D=n==null?void 0:n.plots)!=null&&D.length))for(const p of n.plots)p.overlay===!1||!p.points.length||(p.style==="histogram"||p.style==="columns"?S.addHistogramSeries({color:p.color||"#38e1ff",priceLineVisible:!1,title:p.title}).setData(C(p.points.map(A=>({time:A.time,value:A.value,...A.color?{color:A.color}:{}})))):p.style==="area"?S.addAreaSeries({lineColor:p.color||"#38e1ff",topColor:"rgba(56,225,255,0.22)",bottomColor:"rgba(56,225,255,0.02)",lineWidth:p.linewidth||2,priceLineVisible:!1,title:p.title}).setData(C(p.points.map(A=>({time:A.time,value:A.value})))):S.addLineSeries({color:p.color||"#38e1ff",lineWidth:Math.max(1,Math.min(4,p.linewidth||2)),lineType:p.style==="stepline"?Oe.WithSteps:Oe.Simple,priceLineVisible:!1,title:p.title}).setData(C(p.points.map(A=>({time:A.time,value:A.value,...A.color?{color:A.color}:{}})))));if(W&&((z=n==null?void 0:n.hlines)!=null&&z.length))for(const p of n.hlines)p.overlay!==!1&&B.createPriceLine({price:p.price,color:p.color||"#94a3b8",lineWidth:Math.max(1,Math.min(4,p.linewidth||1)),lineStyle:et(p.linestyle),axisLabelVisible:!0,title:p.title});if((E||!t&&l)&&((se=l==null?void 0:l.ema20)!=null&&se.length&&S.addLineSeries({color:"#1464F6",lineWidth:1,priceLineVisible:!1,lastValueVisible:!1}).setData(C(l.ema20.map(g=>({time:g.time,value:g.value})))),(xe=l==null?void 0:l.ema50)!=null&&xe.length&&S.addLineSeries({color:"#FF8A00",lineWidth:1,priceLineVisible:!1,lastValueVisible:!1}).setData(C(l.ema50.map(g=>({time:g.time,value:g.value})))),(We=l==null?void 0:l.ema200)!=null&&We.length&&S.addLineSeries({color:"#8b5cf6",lineWidth:2,priceLineVisible:!1,lastValueVisible:!1}).setData(C(l.ema200.map(g=>({time:g.time,value:g.value}))))),u&&((He=t==null?void 0:t.closeSeriesAlt)!=null&&He.length)&&((je=t==null?void 0:t.openSeriesAlt)!=null&&je.length)&&(S.addLineSeries({color:"#10D856",lineWidth:2,priceLineVisible:!1,lastValueVisible:!1,title:"KBOs Close"}).setData(C(t.closeSeriesAlt.map(A=>({time:A.time,value:A.value})))),S.addLineSeries({color:"#f43f5e",lineWidth:2,priceLineVisible:!1,lastValueVisible:!1,title:"KBOs Open"}).setData(C(t.openSeriesAlt.map(A=>({time:A.time,value:A.value}))))),M&&(($e=t==null?void 0:t.demaAtr)!=null&&$e.length)&&S.addLineSeries({lineWidth:2,priceLineVisible:!1,lastValueVisible:!1,title:"DEMA ATR"}).setData(C(t.demaAtr.map(g=>({time:g.time,value:g.value,color:g.trend==="BULL"?"#10D856":"#f43f5e"})))),L&&((Ge=(qe=t==null?void 0:t.almaRibbon)==null?void 0:qe.bands)!=null&&Ge.length))for(const p of t.almaRibbon.bands){if(!p.points.length)continue;S.addLineSeries({color:p.color,lineWidth:1,priceLineVisible:!1,lastValueVisible:!1}).setData(C(p.points.map(A=>({time:A.time,value:A.value}))))}const O=(p,g,A)=>{!p||!Number.isFinite(p)||B.createPriceLine({price:p,color:A,lineWidth:2,lineStyle:2,axisLabelVisible:!0,title:g})};o&&(O(o.entry,"ENTRY","#1464F6"),O(o.stopLoss,"STOP LOSS","#f43f5e"),O(o.tp1,"TP1","#10D856"),O(o.tp2,"TP2","#FF8A00"),O(o.tp3,"TP3","#f97316"),(Ke=o.supports)==null||Ke.forEach((p,g)=>O(p,`S${g+1}`,"#06b6d4")),(ze=o.resistances)==null||ze.forEach((p,g)=>O(p,`R${g+1}`,"#8b5cf6")));const Fe=y.length>=2?Math.max(60,Number(y[1].time)-Number(y[0].time)):900,ke=Number(((Ye=y[0])==null?void 0:Ye.time)??0),H=Number(((Ze=y[y.length-1])==null?void 0:Ze.time)??0),v=(p,g)=>{const A=S.timeScale().timeToCoordinate(p);if(A!==null&&Number.isFinite(A))return A;if(y.length>=2){if(p>H){const k=S.timeScale().timeToCoordinate(H),G=S.timeScale().timeToCoordinate(H-Fe);if(k!==null&&G!==null){const K=Math.max(1,k-G);return k+(p-H)/Fe*K}return g-60}if(p<ke)return 0}return null},pe=()=>{const p=s.current;if(!p)return;if(!W||!oe||!n){p.replaceChildren();return}const g=d.clientWidth||600,A=i;p.setAttribute("viewBox",`0 0 ${g} ${A}`);const k="http://www.w3.org/2000/svg",G=document.createDocumentFragment(),K=(x,N)=>{const T=document.createElementNS(k,x);for(const[_,P]of Object.entries(N))P!==void 0&&T.setAttribute(_,String(P));return T};for(const x of n.bgcolors||[]){const N=v(x.time,g);N===null||N<-20||N>g||G.appendChild(K("rect",{x:N-3,y:0,width:6,height:A,fill:x.color}))}for(const x of n.fills||[]){if(x.overlay===!1||x.points.length<2)continue;const N=[],T=[];for(const _ of x.points){const P=v(_.time,g),Z=B.priceToCoordinate(_.top),te=B.priceToCoordinate(_.bottom);P===null||Z===null||te===null||(N.push(`${P.toFixed(1)},${Z.toFixed(1)}`),T.unshift(`${P.toFixed(1)},${te.toFixed(1)}`))}N.length>=2&&G.appendChild(K("polygon",{points:[...N,...T].join(" "),fill:x.color}))}for(const x of n.boxes||[]){const N=B.priceToCoordinate(x.top),T=B.priceToCoordinate(x.bottom);if(N===null||T===null)continue;let _=v(x.leftTime,g),P=v(x.rightTime,g);(x.extend==="right"||x.extend==="both")&&(P=g-58),(x.extend==="left"||x.extend==="both")&&(_=0),_===null&&(_=0),P===null&&(P=Math.min(g-60,_+64));const Z=Math.min(_,P),te=Math.max(8,Math.abs(P-_)),Me=Math.min(N,T),Ae=Math.max(4,Math.abs(T-N));if(!(Z+te<0||Z>g)&&(G.appendChild(K("rect",{x:Z.toFixed(1),y:Me.toFixed(1),width:te.toFixed(1),height:Ae.toFixed(1),rx:3,fill:x.bgcolor||"rgba(43,116,255,0.16)",stroke:x.borderColor||"#2b74ff","stroke-width":x.borderWidth??1,"stroke-dasharray":Ue(x.borderStyle)})),x.text&&Ae>=10&&te>=24)){const Ne=K("text",{x:(Z+5).toFixed(1),y:(Me+Math.min(Ae-3,12)).toFixed(1),fill:x.textColor||x.borderColor||"#e2e8f0","font-size":10,"font-weight":700});Ne.textContent=x.text.slice(0,22),G.appendChild(Ne)}}for(const x of n.lines||[]){const N=B.priceToCoordinate(x.y1),T=B.priceToCoordinate(x.y2);if(N===null||T===null)continue;let _=v(x.x1Time,g),P=v(x.x2Time,g);(x.extend==="right"||x.extend==="both")&&(P=g-58),(x.extend==="left"||x.extend==="both")&&(_=0),!(_===null||P===null)&&G.appendChild(K("line",{x1:_.toFixed(1),y1:N.toFixed(1),x2:P.toFixed(1),y2:T.toFixed(1),stroke:x.color||"#38e1ff","stroke-width":x.width??2,"stroke-dasharray":Ue(x.style)}))}for(const x of n.polylines||[]){const N=[];for(const _ of x.points){const P=v(_.time,g),Z=B.priceToCoordinate(_.price);P!==null&&Z!==null&&N.push({x:P,y:Z})}if(N.length<2)continue;let T=`M ${N[0].x.toFixed(1)} ${N[0].y.toFixed(1)}`;if(x.curved&&N.length>=3){for(let P=1;P<N.length-1;P++){const Z=(N[P].x+N[P+1].x)/2,te=(N[P].y+N[P+1].y)/2;T+=` Q ${N[P].x.toFixed(1)} ${N[P].y.toFixed(1)} ${Z.toFixed(1)} ${te.toFixed(1)}`}const _=N[N.length-1];T+=` L ${_.x.toFixed(1)} ${_.y.toFixed(1)}`}else for(let _=1;_<N.length;_++)T+=` L ${N[_].x.toFixed(1)} ${N[_].y.toFixed(1)}`;x.closed&&(T+=" Z"),G.appendChild(K("path",{d:T,fill:x.fillColor||(x.closed?"rgba(56,225,255,0.12)":"none"),stroke:(x.width??2)>0?x.color||"#38e1ff":"none","stroke-width":x.width??2,"stroke-dasharray":Ue(x.style),"stroke-linejoin":"round","stroke-linecap":"round"}))}for(const x of n.labels||[]){const N=v(x.time,g),T=B.priceToCoordinate(x.price);if(N===null||T===null||N<4||N>g-40)continue;const _=(x.text||"").slice(0,18);if(!_)continue;const P=Math.max(26,_.length*6.5+10),Z=16,Me=x.style==="label_up"||x.yloc==="belowbar"?T+5:T-Z-5,Ae=N-P/2;G.appendChild(K("rect",{x:Ae.toFixed(1),y:Me.toFixed(1),width:P.toFixed(1),height:Z,rx:4,fill:x.color||"#2b74ff"}));const Ne=K("text",{x:N.toFixed(1),y:(Me+11.5).toFixed(1),"text-anchor":"middle",fill:x.textcolor||"#ffffff","font-size":9.5,"font-weight":800});Ne.textContent=_,G.appendChild(Ne)}p.replaceChildren(G)},ne=()=>requestAnimationFrame(pe);ne(),S.timeScale().subscribeVisibleTimeRangeChange(ne);let ee=null;const j=h.current,Le=((n==null?void 0:n.plots)||[]).filter(p=>p.overlay===!1&&p.points.length);if(W&&j&&Le.length>0){ee=Qe(j,{width:Math.max(280,j.clientWidth||600),height:135,layout:{background:{type:Je.Solid,color:f?"#f8fafc":"#050915"},textColor:f?"#4b6491":"#96a9cf"},grid:{vertLines:{color:f?"rgba(12, 68, 200, 0.05)":"rgba(120, 165, 255, 0.05)"},horzLines:{color:f?"rgba(12, 68, 200, 0.05)":"rgba(120, 165, 255, 0.05)"}},timeScale:{timeVisible:!0,borderColor:"rgba(120,165,255,0.12)"},rightPriceScale:{borderColor:"rgba(120,165,255,0.12)"}});let p=null;for(const g of Le)if(g.style==="histogram"||g.style==="columns"){const A=ee.addHistogramSeries({color:g.color||"#38e1ff",title:g.title});A.setData(C(g.points.map(k=>({time:k.time,value:k.value,...k.color?{color:k.color}:{}})))),p||(p=A)}else{const A=ee.addLineSeries({color:g.color||"#38e1ff",lineWidth:2,title:g.title});A.setData(C(g.points.map(k=>({time:k.time,value:k.value})))),p||(p=A)}if(p&&((Xe=n==null?void 0:n.hlines)!=null&&Xe.length))for(const g of n.hlines)p.createPriceLine({price:g.price,color:g.color||"#94a3b8",lineWidth:1,lineStyle:et(g.linestyle),axisLabelVisible:!0,title:g.title});ee.timeScale().fitContent()}const ie=new ResizeObserver(()=>{d&&d.clientWidth>0&&(S.applyOptions({width:d.clientWidth}),ne()),j&&ee&&j.clientWidth>0&&ee.applyOptions({width:j.clientWidth})});return ie.observe(d),()=>{ie.disconnect();try{S.timeScale().unsubscribeVisibleTimeRangeChange(ne)}catch{}try{S.remove()}catch{}if(ee)try{ee.remove()}catch{}}},[e,o,l,t,n,r,i,u,M,L,E,W,oe,ce,f]);const Se=!!(n&&((((he=n.boxes)==null?void 0:he.length)||0)>0||(((fe=n.lines)==null?void 0:fe.length)||0)>0||(((me=n.labels)==null?void 0:me.length)||0)>0||(((ae=n.fills)==null?void 0:ae.length)||0)>0||(((de=n.polylines)==null?void 0:de.length)||0)>0||(((ue=n.tables)==null?void 0:ue.length)||0)>0));return $.jsxs("div",{className:"space-y-2",children:[(t||n)&&$.jsxs("div",{className:"flex flex-wrap items-center gap-1.5 text-[10px]",children:[n&&$.jsxs("button",{type:"button",onClick:()=>le(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${W?"btn-lime":"surface-soft text-dim"}`,children:[n.language?`${n.language.toUpperCase()} · `:"",n.title]}),Se&&$.jsx("button",{type:"button",onClick:()=>Ve(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${oe?"btn-cobalt":"surface-soft text-dim"}`,children:"TV Graphics (Box/Label/Table)"}),$.jsx("button",{type:"button",onClick:()=>b(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${u?"btn-emerald":"surface-soft text-dim"}`,children:"KBOs HTF"}),$.jsx("button",{type:"button",onClick:()=>F(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${M?"btn-cobalt":"surface-soft text-dim"}`,children:"DEMA ATR"}),$.jsx("button",{type:"button",onClick:()=>V(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${L?"banner-cobalt-soft text-brand":"surface-soft text-dim"}`,children:"RLA MA Ribbon"}),$.jsx("button",{type:"button",onClick:()=>De(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${ce?"btn-cobalt":"surface-soft text-dim"}`,children:"BUY/SELL Arrows"}),l&&$.jsx("button",{type:"button",onClick:()=>U(d=>!d),className:`px-2.5 py-1 rounded-lg border font-bold transition ${E?"bg-[#FF8A00]/15 text-flame border-[#FF8A00]/40":"surface-soft text-dim"}`,children:"EMA 20/50/200"})]}),$.jsxs("div",{className:"relative w-full rounded-2xl overflow-hidden border",children:[$.jsx("div",{ref:a,className:"w-full"}),$.jsx("svg",{ref:s,className:"pointer-events-none absolute inset-0 w-full h-full z-10"}),W&&oe&&((w=n==null?void 0:n.tables)==null?void 0:w.map((d,C)=>{const S=Array.from({length:d.rows},()=>Array.from({length:d.columns},()=>{}));for(const R of d.cells)R.row>=0&&R.row<d.rows&&R.col>=0&&R.col<d.columns&&(S[R.row][R.col]=R);return $.jsx("div",{dir:"ltr",style:{background:d.bgcolor,borderColor:d.borderColor,borderWidth:d.borderWidth??1},className:`pointer-events-none absolute z-20 rounded-xl border backdrop-blur-md shadow-lg overflow-hidden text-[10px] font-mono ${xt(d.position)}`,children:$.jsx("table",{className:"border-collapse",children:$.jsx("tbody",{children:S.map((R,q)=>$.jsx("tr",{children:R.map((B,I)=>$.jsx("td",{style:{background:B!=null&&B.bgcolor&&B.bgcolor!=="transparent"?B.bgcolor:void 0,color:(B==null?void 0:B.textColor)||"#e2e8f0",borderColor:d.borderColor},className:"px-2 py-1 border border-white/10 whitespace-nowrap font-bold",children:(B==null?void 0:B.text)??""},I))},q))})})},`tv_tbl_${C}`)}))]}),ve&&$.jsx("div",{className:"w-full rounded-2xl overflow-hidden border",children:$.jsx("div",{ref:h,className:"w-full"})})]})}export{Wt as A,vt as B,Gt as C,J as D,kt as E,qt as S,Re as a,bt as b,St as c,jt as d,Y as e,yt as f,$t as g,Ft as h,Ee as i,nt as j,Rt as k,Vt as l,Ht as m,Pt as n,Et as o,It as p,Tt as q,it as r,Q as s,_t as t,Ct as u,Lt as v,re as w,Bt as x,Dt as y,Ut as z};
