// The held-out test in scripts/parallel_timing.py fits *relative*
// joint angles, leaving the centre of mass and both boots to the player.
// All deltas are per side. Stretching one arm retracts the other.
export class ParallelTiming {
  elbow=0;
  shoulder=0;
  update(left:number,right:number,weight:number){
    const shift=Math.max(-.42,Math.min(.42,.5*(right-left)))*weight;
    this.elbow=.3043*shift;
    // Project wrist travel onto the current rig. Upper-arm lengths
    // are 232 and 280 mm on this model and the reference, respectively.
    // Subtract the part already contributed by the elbow before solving
    // for the upper arm, using moment arms in the neutral pole stance.
    const wrist=.3951*(.232/.28)*shift;
    this.shoulder=(wrist-.19*this.elbow)/.273;
  }
}
