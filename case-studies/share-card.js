/* PSYWERX case cards. The only inputs are published case fields and local editorial art. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const dialog = $('card-dialog');
  const navy = '#08344b', teal = '#09645f', orange = '#ea9750', ink = '#163443';
  const paper = '#fbfaf5', sans = '"Segoe UI", Arial, sans-serif', serif = 'Georgia, "Times New Roman", serif';
  const images = new Map();
  const specific = {
    Bee:0,VNSawmill:1,PAdLLedger:2,VLImitate:3,WGParley:24,CGhWhat:12,AliCart:14,
    GkkAunt:21,ZGSky:30,GkwScreen:31,CRSeat:32,GkyLoan:29,NWReply:21,PRGiant:33
  };
  const general = {'Military & security':24,'Commercial':13,'Politics & government':25,
    'Public health':27,'Social advocacy':28,'Public safety':26,'Work & organizations':18,
    'Humanitarian relief':16,'Education & culture':17,'Environment':19};
  const subjects = [
    [/umbrella/i,29], [/radio|broadcast station/i,3], [/leaflet|airdrop/i,4],
    [/printing|newspaper|newsprint|headline|editorial|front page|press office/i,5],
    [/ballot|voting|election|voter|polling place/i,9], [/movie|cinema|\bfilm/i,15],
    [/television|\bTV\b/i,22], [/stadium|football|soccer|olympic|rugby|baseball/i,23],
    [/speeches|speech|orator|speaker|sermon/i,6], [/demonstrators|marchers|protest|march on|picket/i,10],
    [/postcard|envelope|\bletters?\b|postage|post office|postal/i,21],
    [/smartphone|coupon|grocery|online shopping|shopping cart/i,14],
    [/road safety|driver|speeding|traffic|roadside|seat belt/i,20],
    [/classroom|teaching|school|pupil|homework/i,17],
    [/agreement|negotiat|ceasefire|peace talks/i,8],
    [/infantry|army|battalion|troops|soldiers|military training/i,7],
    [/donations?|refugees?|relief supplies/i,16], [/packaging|supermarket/i,13]
  ];
  function illustration(e) {
    if (Object.hasOwn(specific,e.id)) return specific[e.id];
    if (e.period.includes('Before 1800') || e.period.includes('1800–1899')) {
      return /umbrella/i.test(e.title) ? 29 : /sail|navy|ship|naval/i.test(e.title) ? 11 : 33;
    }
    const match = subjects.find(([re]) => re.test(e.title));
    return match ? match[1] : general[e.setting] ?? 35;
  }
  async function getArt(id) {
    const sheet = 'abc'[Math.floor(id/12)];
    if (!images.has(sheet)) {
      const img = new Image();
      img.src = 'illustrations-' + sheet + '.webp';
      images.set(sheet, img.decode().then(() => img).catch(error => {
        images.delete(sheet);
        throw error;
      }));
    }
    return images.get(sheet);
  }

  // Measure the actual fonts before placing any text. Grow the canvas for long cases.
  function render(e, detail, url, art, id) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    const W=2048, left=68, leftW=1086, right=1240, rightW=W-right-left;
    const family = (size,weight=500,face=sans) => weight+' '+size+'px '+face;
    function box(x,y,w,h,color) { ctx.fillStyle=color; ctx.fillRect(x,y,w,h); }
    function line(text,x,y,font,color,w,align='left') {
      ctx.font=font;
      ctx.textAlign=align;
      ctx.fillStyle=color;
      ctx.fillText(text,x,y,w);
    }
    function paragraph(text,font,width,leading,gap=0) {
      ctx.font=font;
      const lines=[];
      let s='';
      for (const word of text.split(/\s+(?!\d(?:,\s*\d)*\]$)/)) {
        const test=s ? s+' '+word : word;
        if (s && ctx.measureText(test).width > width && !/^\[\d/.test(word)) {
          lines.push(s); s=word;
        } else s=test;
      }
      if (s) lines.push(s);
      return {lines,font,width,leading,height:lines.length*leading+gap};
    }
    const draw=(p,x,y,color)=>{
      for(const s of p.lines){ line(s,x,y,p.font,color,p.width); y+=p.leading; }
    };
    const clean = s=>s.replace(/\*([^*\n]+)\*/g,'$1');
    const cite = refs=>' ['+refs.join(', ')+']';
    const maxHeight=rows=>rows.reduce((h,r)=>h+r.height,0);
    const title = paragraph(e.title, family(66,740),leftW,75);
    const story = detail.what.map(([text,refs])=>clean(text)+cite(refs));
    let body,storyY=190+title.height+84;
    for (let size=39; size>=28; size--) {
      body=story.map(t=>paragraph(t,family(size,400,serif),leftW,Math.ceil(size*1.31),20));
      if (storyY+maxHeight(body)<1280) break;
    }
    const mech=detail.how.map(([concept,,refs])=>paragraph(
      concept.replace(/\.$/,'')+cite(refs),family(38,660),rightW-118,47,12));
    const needed=mech.map(p=>p.height+26);
    const base=Math.max(1100,storyY+maxHeight(body)+20,700+needed.reduce((a,b)=>a+b,0));
    const refW=(W-left*2-52)/2;
    const sources=Object.entries(detail.sources).map(([n,[name]])=>({
      n, text:paragraph(name,family(25,500),refW-55,33,10)
    }));
    let refH=0;
    for(let i=0;i<sources.length;i+=2)refH+=Math.max(sources[i].text.height,sources[i+1]?.text.height||0);
    const H=base+100+refH+23;
    canvas.width=W;canvas.height=H;ctx.textBaseline='top';
    box(0,0,W,H,paper);box(0,0,W,138,'white');box(0,0,W,12,teal);
    box(left,137,W-2*left,2,'#d1dfdd');
    const logo=document.querySelector('.brand img');
    if (logo.naturalWidth) ctx.drawImage(logo,left,41,318,65);
    else line('PSYWERX',left,45,family(48,720),navy,315);
    box(432,47,2,55,'#c3d4d5');
    line('CASE  '+e.sequence,475,55,family(30,700),teal,420);
    line(e.setting.toUpperCase()+'     /     '+e.date,W-left,53,family(32,650),navy,1030,'right');
    draw(title,left,190,navy);
    box(left,storyY-52,64,6,orange);
    line('WHAT HAPPENED',left+88,storyY-69,family(28,750),teal,800);
    for(const p of body){ draw(p,left,storyY,ink);storyY+=p.height; }
    box(1197,190,2,base-240,'#ccdad7');
    const tile=id%12, sw=art.naturalWidth/3,sh=art.naturalHeight/4;
    ctx.drawImage(art,(tile%3)*sw+5,Math.floor(tile/3)*sh+4,sw-10,sh-8,right,190,rightW,370);
    line('AI-generated editorial illustration',right+rightW,568,family(21,500),'#4c6269',rightW,'right');
    box(right,628,62,6,orange);
    line('POSSIBLE INFLUENCE MECHANISMS',right+82,609,family(28,750),teal,rightW-82);
    const extra=Math.min(85,Math.floor((base-700-needed.reduce((a,b)=>a+b,0))/mech.length));
    let y=676;
    for (const [i,p] of mech.entries()){
      const h=needed[i]+extra;
      box(right,y,rightW,2,'#c4d6d6');
      line(String(i+1).padStart(2,'0'),right,y+(h-47)/2,family(33,650),teal,76);
      draw(p,right+93,y+(h-p.lines.length*p.leading)/2,navy);
      y+=h;
    }
    box(0,base,W,H-base,navy);
    line('SOURCES',left,base+27,family(27,750),'#a4e3d7',460);
    line(url.replace(/^https:\/\//,''),W-left,base+22,family(30,650),'white',1370,'right');
    y=base+88;
    for(let i=0;i<sources.length;i+=2) {
      const pair=sources.slice(i,i+2);
      for(const [j,ref] of pair.entries()) {
        const x=left+j*(refW+52);
        line('['+ref.n+']',x,y,family(25,720),'#ffbe86',47);
        draw(ref.text,x+55,y,'white');
      }
      y+=Math.max(...pair.map(r=>r.text.height));
    }
    return canvas;
  }

  // Link composers accept text or a URL. Offer an actual PNG for the device share
  // sheet and an explicit copy/download path for attaching it to a post.
  const names = {linkedin:'LinkedIn',x:'X',bluesky:'Bluesky'};
  const platformLinks = (e,url) => ({
    linkedin: 'https://www.linkedin.com/sharing/share-offsite/?'+new URLSearchParams({url}),
    x: 'https://twitter.com/intent/tweet?'+new URLSearchParams({text:e.title,url}),
    bluesky: 'https://bsky.app/intent/compose?'+new URLSearchParams({text:e.title+'\n'+url})
  });
  let session=0, imageURL;
  function release() {
    session++;
    if (imageURL) URL.revokeObjectURL(imageURL);
    imageURL=null;
    $('picture').removeAttribute('src');
    $('open-picture').removeAttribute('href');
    $('open-picture').hidden=true;
    for(const id of ['save-card','copy-card','native-card','caption']) $(id).onclick=null;
  }
  const say = text => { $('card-message').textContent=text; };
  function open(e,detail,url,key) {
    release();
    const token=session, name=names[key], caption=e.title+'\n\n'+url;
    $('card-title').textContent='Share on '+name;
    $('compose').textContent='Open '+name+' ↗';
    $('compose').href=platformLinks(e,url)[key];
    $('caption-text').hidden=true;
    $('native-card').hidden=true;
    $('copy-card').hidden=typeof ClipboardItem==='undefined'||!navigator.clipboard?.write;
    $('copy-card').disabled=$('save-card').disabled=true;
    $('caption').onclick=async()=>{
      try { await navigator.clipboard.writeText(caption); say('Caption and public link copied.'); }
      catch { $('caption-text').value=caption;$('caption-text').hidden=false;$('caption-text').select(); }
    };
    say('Preparing the illustrated case card…');
    dialog.showModal();
    dialog.scrollTop=0;
    const id=illustration(e);
    getArt(id).then(async art=>{
      if (session!==token) return;
      const canvas=render(e,detail,url,art,id);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (!png) throw Error('PNG unavailable');
      if (session!==token) return;
      const file=new File([png],'PSYWERX-'+e.sequence+'-'+e.id+'.png',{type:'image/png'});
      imageURL=URL.createObjectURL(png);
      $('picture').src=imageURL;
      $('picture').alt=e.title+' — illustrated case card with the full account, possible mechanisms and sources. Open full size.';
      $('open-picture').href=imageURL;
      $('open-picture').hidden=false;
      $('save-card').disabled=$('copy-card').disabled=false;
      say('Save or copy the card, then open '+name+' and attach or paste it. Select the image for a larger view.');
      $('save-card').onclick=()=>{
        const a=document.createElement('a');
        a.href=imageURL;a.download=file.name;
        document.body.append(a);a.click();a.remove();
      };
      $('copy-card').onclick=async()=>{
        try {
          await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
          say('Image copied. Paste it in your post on '+name+'.');
        } catch { say('Your browser couldn’t copy the image. Save the PNG and attach it to your post.'); }
      };
      if (navigator.share && navigator.canShare?.({files:[file]})) {
        $('native-card').hidden=false;
        $('native-card').onclick=async()=>{
          try { await navigator.share({files:[file],text:caption}); }
          catch(error) {
            if (error.name!=='AbortError') say('Save the PNG and attach it to your post instead.');
          }
        };
      }
    }).catch(()=>{
      if (session===token) say('The image couldn’t load. Close and reopen the card to retry, or share the case link.');
    });
  }
  $('close-card').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!dialog.open)release();});
  window.PsywerxCard={open};
})();
