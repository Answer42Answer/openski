import { MathUtils } from 'three';

const smooth=MathUtils.smoothstep;

/** Air resonating around clothing and helmet vents. Use two detuned
 * sets of partials with a falling upper spectrum, silent at walking
 * speed. The runner's dry harmonic is independent of the air channel. */
export class RideSound {
  private readonly wind: GainNode;
  private readonly hum: GainNode;
  private readonly low: OscillatorNode;
  private readonly high: OscillatorNode;
  private readonly blade: OscillatorNode;

  constructor(ctx:AudioContext, bus:GainNode) {
    this.wind=ctx.createGain();
    this.hum=ctx.createGain();
    this.wind.gain.value=this.hum.gain.value=0;
    this.wind.connect(bus);
    this.hum.connect(bus);
    const real=new Float32Array(512),imag=new Float32Array(512);
    for(let i=32;i<512;i++){
      const phase=i*i*2.399963;
      const a=(1-smooth(i,128,511))*(1/(1+((i-82)/34)**2)+.28/(1+((i-253)/63)**2));
      real[i]=a*Math.cos(phase);
      imag[i]=a*Math.sin(phase);
    }
    const vents=ctx.createPeriodicWave(real,imag);
    this.low=ctx.createOscillator();
    this.high=ctx.createOscillator();
    this.blade=ctx.createOscillator();
    this.low.setPeriodicWave(vents);
    this.high.setPeriodicWave(vents);
    this.blade.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(4),new Float32Array([0,1,.31,.10])));
    this.low.connect(this.wind);
    this.high.connect(this.wind);
    this.blade.connect(this.hum);
    // Start on the intended bands even when audio unlocks at speed.
    this.low.frequency.value=.88;
    this.high.frequency.value=1.32;
    this.blade.frequency.value=43;
    this.low.start();
    this.high.start();
    this.blade.start();
  }

  update(kmh:number,corduroy:number,edge:number,time:number) {
    const flow=smooth(kmh,14,106),bite=Math.min(1,Math.abs(edge));
    const gust=.91+.06*Math.sin(time*2.37)+.03*Math.sin(time*5.31);
    this.wind.gain.setTargetAtTime(.21*flow*gust,time,.16);
    this.low.frequency.setTargetAtTime(.88+.84*flow,time,.21);
    this.high.frequency.setTargetAtTime(1.27+1.16*flow+.057*gust,time,.16);
    // Inferred 56 mm tooth pitch. The compliant deck excites the lower
    // partial first, brightening as the edge digs in.
    const pitch=kmh/(3.6*.056);
    this.blade.frequency.setTargetAtTime(Math.min(420,43+pitch*(.46+.2*bite)),time,.041);
    this.hum.gain.setTargetAtTime(corduroy*smooth(kmh,4,43)*(.022+.036*bite),time,.038);
  }

  dispose(){
    this.low.stop();
    this.high.stop();
    this.blade.stop();
    this.wind.disconnect();
    this.hum.disconnect();
  }
}
