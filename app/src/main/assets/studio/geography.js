export const N=96;
export const islands=[[33,39,28,34],[77,24,14,18],[73,73,18,15],[22,79,12,10]];
export const riverX=z=>32+4*Math.sin(z*.14)+2*Math.sin(z*.31);
export const river=(x,z)=>z>8&&z<72&&Math.abs(x-riverX(z))<1.4;
export function elevation(x,z){if(x<0||x>=N||z<0||z>=N)return -1;let h=Math.max(...islands.map(([a,b,w,d])=>1-Math.hypot((x-a)/w,(z-b)/d)));h+=.065*Math.sin(x*.31)*Math.cos(z*.26)+.035*Math.sin((x+z)*.63);if(z>8&&z<72&&Math.abs(x-riverX(z))<2&&x<47)h=Math.min(h,.035);return h}
export const land=(x,z)=>elevation(x,z)>0;
export const height=(x,z)=>land(x,z)?elevation(x,z)*7:-.25;
export const surface=(x,z)=>Math.max(height(x,z),river(x,z)?.30:-.08);
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
export const worldPosition=(x,z)=>[x-48,surface(x,z),z-48];
