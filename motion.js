const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const hero = document.querySelector('.hero-art');
const heroPhoto = document.querySelector('.hero-photo');
const heroScene = document.querySelector('#three-stage');
const heroNote = document.querySelector('.floating-note');
const story = document.querySelector('.story-art');
const storyCircle = document.querySelector('.story-circle');
const storyGift = document.querySelector('.story-gift');

// Scroll layers move at distinct, restrained speeds for a true depth effect.
let queued = false;
function updateScrollLayers(){
  queued = false;
  if(reduceMotion.matches) return;
  const h = hero.getBoundingClientRect();
  const heroProgress = Math.max(-1,Math.min(1,(h.top + h.height*.15)/(window.innerHeight+h.height)));
  heroPhoto.style.transform = `translate3d(0,${heroProgress*34}px,0) scale(1.1)`;
  heroScene.style.transform = `translate3d(0,${heroProgress*54}px,0)`;
  heroNote.style.transform = `translate3d(0,${heroProgress*-15}px,0) rotate(-3deg)`;
  const r = story.getBoundingClientRect();
  const storyProgress = Math.max(-1,Math.min(1,(window.innerHeight-r.top)/(window.innerHeight+r.height)));
  storyCircle.style.translate = `0 ${storyProgress*-30}px`;
  storyGift.style.translate = `0 ${storyProgress*22}px`;
}
window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(updateScrollLayers)}},{passive:true});
window.addEventListener('resize',updateScrollLayers,{passive:true});
updateScrollLayers();

// Gentle pointer depth on the hero illustration, disabled for touch and reduced motion.
if(finePointer.matches && !reduceMotion.matches){
  hero.addEventListener('pointermove',event=>{
    const rect=hero.getBoundingClientRect();
    const x=(event.clientX-rect.left)/rect.width-.5;
    const y=(event.clientY-rect.top)/rect.height-.5;
    heroScene.style.setProperty('--pointer-x',`${x*13}px`);
    heroScene.style.setProperty('--pointer-y',`${y*10}px`);
    heroPhoto.style.setProperty('--pointer-x',`${x*-8}px`);
    heroPhoto.style.setProperty('--pointer-y',`${y*-6}px`);
  });
  hero.addEventListener('pointerleave',()=>{
    heroScene.style.setProperty('--pointer-x','0px');heroScene.style.setProperty('--pointer-y','0px');
    heroPhoto.style.setProperty('--pointer-x','0px');heroPhoto.style.setProperty('--pointer-y','0px');
  });
}

// Reveal editorial sections and newly rendered product cards as they enter view.
const revealObserver = new IntersectionObserver(entries=>{
  for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target)}}
},{threshold:.12,rootMargin:'0px 0px -28px 0px'});
function watchRevealTargets(){
  document.querySelectorAll('.categories .section-heading,.category-tile,.shop-heading,.filter-chip,.product-card,.story-copy,.newsletter>*').forEach((el,index)=>{
    if(el.dataset.revealBound)return;el.dataset.revealBound='true';el.classList.add('motion-reveal');
    if(el.matches('.category-tile,.product-card,.filter-chip'))el.style.transitionDelay=`${(index%4)*55}ms`;
    if(reduceMotion.matches)el.classList.add('is-visible');else revealObserver.observe(el);
  });
}
watchRevealTargets();
const productGrid=document.querySelector('#product-grid');
new MutationObserver(watchRevealTargets).observe(productGrid,{childList:true});
reduceMotion.addEventListener?.('change',event=>{if(event.matches)document.querySelectorAll('.motion-reveal').forEach(el=>el.classList.add('is-visible'))});

// Subtle, lightweight snowfall overlay; disabled when reduced motion is preferred.
if(!reduceMotion.matches){
  const snow=document.createElement('canvas');
  snow.className='snow-canvas';
  snow.setAttribute('aria-hidden','true');
  document.body.appendChild(snow);
  const ctx=snow.getContext('2d');
  if(ctx){
    const count=window.innerWidth<760?14:26;
    const flakes=Array.from({length:count},()=>({
      x:Math.random()*window.innerWidth,
      y:Math.random()*window.innerHeight,
      r:1+Math.random()*1.8,
      vy:.28+Math.random()*.42,
      vx:(Math.random()-.5)*.22,
      a:.25+Math.random()*.35
    }));
    const resizeSnow=()=>{snow.width=window.innerWidth;snow.height=window.innerHeight};
    resizeSnow();
    window.addEventListener('resize',resizeSnow,{passive:true});
    let snowFrame;
    const tickSnow=()=>{
      if(!document.hidden && !reduceMotion.matches){
        ctx.clearRect(0,0,snow.width,snow.height);
        for(const f of flakes){
          f.y+=f.vy;f.x+=f.vx;
          if(f.y>snow.height+4){f.y=-4;f.x=Math.random()*snow.width}
          if(f.x>snow.width+4)f.x=-4;
          if(f.x<-4)f.x=snow.width+4;
          ctx.fillStyle=`rgba(255,253,250,${f.a})`;
          ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();
        }
      }
      snowFrame=requestAnimationFrame(tickSnow);
    };
    tickSnow();
    reduceMotion.addEventListener?.('change',e=>{if(e.matches){cancelAnimationFrame(snowFrame);snow.remove()}});
  }
}
