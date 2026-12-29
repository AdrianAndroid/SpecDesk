import {useEffect,useState} from 'react';

const defaults={left:206,right:255,terminal:480,leftOpen:true,rightOpen:true};
const bounds={left:[160,300],right:[220,360],terminal:[360,720]};
const clamp=(n,[min,max])=>Math.min(max,Math.max(min,n));
export function useWorkspaceLayout(mode){
  const [prefs,setPrefs]=useState(()=>{
    try{const p=JSON.parse(localStorage.getItem('specdesk-layout'))||{};return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,typeof p[k]===typeof v?(bounds[k]?clamp(p[k],bounds[k]):p[k]):v]));}catch{return defaults;}
  });
  const [width,setWidth]=useState(()=>document.documentElement.clientWidth);
  useEffect(()=>{const observer=new ResizeObserver(()=>setWidth(document.documentElement.clientWidth));observer.observe(document.documentElement);return()=>observer.disconnect();},[]);
  useEffect(()=>{try{localStorage.setItem('specdesk-layout',JSON.stringify(prefs));}catch{/* preference is optional */}},[prefs]);
  const room=width-480-16;
  const [drawer,setDrawer]=useState(null);
  const compact=width< (mode==='terminal'?1020:900) || room<(prefs.leftOpen?bounds.left[0]:0)+(prefs.rightOpen?bounds[mode][0]:0);
  const leftOpen=compact?drawer==='left':prefs.leftOpen;
  const rightOpen=compact?drawer==='right':prefs.rightOpen;
  const rightSize=prefs.rightOpen?Math.min(prefs[mode],Math.max(bounds[mode][0],room-(prefs.leftOpen?bounds.left[0]:0))):0;
  const leftSize=prefs.leftOpen?Math.min(prefs.left,Math.max(bounds.left[0],room-rightSize)):0;
  function gutter(side){
    const key=side==='left'?'left':mode;
    const size=side==='left'?leftSize:rightSize;
    const max=Math.max(bounds[key][0],Math.min(bounds[key][1],room-(side==='left'?rightSize:leftSize)));
    const update=n=>setPrefs(p=>({...p,[key]:clamp(n,[bounds[key][0],max])}));
    return {role:'separator',tabIndex:0,'aria-orientation':'vertical','aria-label':side==='left'?'调整左栏宽度':'调整右栏宽度','aria-valuemin':bounds[key][0],'aria-valuemax':max,'aria-valuenow':size,
      onKeyDown:e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();update(e.key==='Home'?bounds[key][0]:e.key==='End'?max:size+(e.key==='ArrowRight'?1:-1)*(side==='left'?1:-1)*16);},
      onPointerDown:e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.start=String(e.clientX);e.currentTarget.dataset.width=String(size);},
      onPointerMove:e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))update(Number(e.currentTarget.dataset.width)+(e.clientX-Number(e.currentTarget.dataset.start))*(side==='left'?1:-1));}};
  }
  function setOpen(side,open){
    setDrawer(d=>open?side:d===side?null:d);
    if(!compact)setPrefs(p=>({...p,[`${side}Open`]:open}));
  }
  return {compact,leftOpen,rightOpen,leftSize,rightSize,gutter,setOpen};
}
