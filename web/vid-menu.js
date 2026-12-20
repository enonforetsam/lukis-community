function drawVidMenu(ctx,cards,cursor,x,y,w,h,wide=w>h*1.25) {
  const gap=Math.min(w,h)*.035;
  const slot=wide?(w-gap*(cards.length-1))/cards.length:w;
  const layout=cards.map(({img,board},i)=>{
    const distance=Math.min(1,Math.abs(i-cursor));
    const ratio=board.w&&board.h?board.w/board.h:img.width/img.height;
    const width=Math.min(slot,h*ratio)*(1-(wide?.08:.16)*distance);
    const height=width/ratio;
    return {img,distance,width,height};
  });
  ctx.save();
  const alpha=ctx.globalAlpha;
  layout.forEach(({img,distance,width,height},i)=>{
    if(!wide&&distance===1)return;
    let cx=x+slot/2+i*(slot+gap);
    if(!wide){
      const other=layout[i<cursor?i+1:i-1];
      const otherWidth=other?.width??width;
      // Close the gap mid-slide, but clear the centred card's side margins at either hold.
      const clearance=(w-otherWidth)/2*distance**4;
      cx=x+w/2+(i-cursor)*((width+otherWidth)/2+gap+clearance);
    }
    ctx.globalAlpha=alpha*(1-(wide?.2:.36)*distance);
    ctx.drawImage(img,cx-width/2,y+(h-height)/2,width,height);
  });
  ctx.restore();
}
