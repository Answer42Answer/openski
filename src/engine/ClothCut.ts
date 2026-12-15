/**
 * A chase-view quad spans two columns and either one or two rows of the
 * original pattern. Test each shared edge against its own chord, so both
 * adjoining quads always agree on the extra vertex, including at the fly.
 * Keep sharp creases even when the surrounding fabric can be coarsened.
 */
export function clothCut(xyz:number[],out:number[],retain?:(i:number)=>boolean){
  function keep(a:number,m:number,b:number){
    if(retain?.(m))return true;
    let d=0;
    for(let k=0;k<3;k++){
      const x=xyz[3*m+k]-.5*(xyz[3*a+k]+xyz[3*b+k]);
      d+=x*x;
    }
    return d>.00355**2;
  }
  return function quad(flip:boolean,a:number,b:number,c:number,d:number,
                       lo:number,hi:number,left?:number,centre?:number,right?:number){
    function tri(x:number,y:number,z:number){
      if(flip)out.push(x,z,y);
      else out.push(x,y,z);
    }
    const bottom=keep(a,lo,c),top=keep(b,hi,d);
    if(left!==undefined&&centre!==undefined&&right!==undefined){
      const l=keep(a,left,b),r=keep(c,right,d);
      if(l||r||top||bottom||keep(b,centre,c)){
        if(l){tri(a,left,centre);tri(left,b,centre);}else tri(a,b,centre);
        if(top){tri(b,hi,centre);tri(hi,d,centre);}else tri(b,d,centre);
        if(r){tri(d,right,centre);tri(right,c,centre);}else tri(d,c,centre);
        if(bottom){tri(c,lo,centre);tri(lo,a,centre);}else tri(c,a,centre);
        return;
      }
    }else if(top&&bottom){
      tri(a,b,lo);tri(lo,b,hi);tri(lo,hi,c);tri(c,hi,d);
      return;
    }
    if(bottom){tri(a,b,lo);tri(lo,b,c);}else tri(a,b,c);
    if(top){tri(c,b,hi);tri(c,hi,d);}else tri(c,b,d);
  };
}
