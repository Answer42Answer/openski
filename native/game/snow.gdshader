shader_type spatial;
render_mode cull_disabled;
uniform bool groomed = false;
uniform sampler2D winter: filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D snow: filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D powder: filter_linear_mipmap, repeat_enable;
uniform sampler2D rock: filter_linear_mipmap, repeat_enable;
varying vec3 world;
varying vec2 survey;
varying float slope;
void vertex(){
	world=VERTEX;
	slope=abs(NORMAL.y);
	vec2 d=max(abs(world.xz)-5120.,vec2(0.));
	survey=textureSize(winter,0).x==2048?
		(world.xz+sign(world.xz)*(2.*d/(1.+sqrt(1.+d/1024.))-d))/20480.:world.xz/13600.;
}
float prior_track(float x,float wave){
	float u=abs(fract(x+wave)-.5);
	return smoothstep(.0,.018,abs(u-.034)) - 1.;
}
void fragment(){
	float dist=length(VERTEX);
	vec2 p=world.xz;
	vec3 col=vec3(.79,.855,.955);
	vec2 bump;
	if(groomed && COLOR.r>.33){
		float wind=texture(powder,p*.046).b;
		vec2 drift=mat2(vec2(.882,.471),vec2(-.471,.882))*p;
		vec3 scan=texture(snow,drift*.245+.12*wind).rgb;
		vec3 dust=texture(powder,p*.332+.08*wind).rgb;
		vec3 grain=mix(scan,dust,.62*smoothstep(.28,.78,wind));
		float rib=sin(UV.x*72.+wind*1.7);
		float close=1.-smoothstep(.009,.043,fwidth(UV.x));
		float track=prior_track(UV.x*.159,.46*sin(.094*UV.y))+
			prior_track(UV.x*.117,.74*sin(.057*UV.y+.07*UV.x)+.015*UV.y);
		float seam=smoothstep(.485,.5,abs(fract(UV.x*.178)-.5));
		col*=1.+.27*(grain.b-.5)+.12*(wind-.5)+rib*.047*close
			+(.087*track-.043*seam)*(1.-smoothstep(10.,47.,dist));
		bump=(grain.rg-.5)*.47+vec2(.051*rib*close,0.);
	}else{
		vec2 q=p*.0044+vec2(.00062,.003)*world.y;
		vec3 stone=texture(rock,q).rgb;
		vec3 crack=texture(rock,p*.017+world.y*.019).rgb;
		float steep=1.-smoothstep(.79,.968,slope);
		float fade=1.-smoothstep(.378,.492,max(abs(survey.x),abs(survey.y)));
		float s=texture(winter,survey+.5,-.55).r;
		float mean=textureLod(winter,survey+.5,3.).r;
		float bare=clamp((s-.028)*1.03,0.,1.);
		if(textureSize(winter,0).x==2048)bare=mix(bare,smoothstep(.096,.526,bare),.36);
		float breakup=(.5-stone.b)*.67+(.5-crack.b)*.43;
		float nearby=smoothstep(12.,95.,dist);
		float exposed=mix(.8*steep,clamp(bare+.62*(s-mean)+steep*.43,0.,1.),fade*smoothstep(.001,.027,s));
		float rock_mask=smoothstep(.1,.82,exposed+breakup*(.12+exposed));
		col*=1.-.42*COLOR.g-.31*exposed-.84*(s-mean)*fade*nearby-.34*breakup;
		col=mix(col,vec3(.145,.137,.139)*(1.-breakup),rock_mask*nearby);
		bump=(stone.rg-.5)*.63+(crack.rg-.5)*.38;
	}
	NORMAL=normalize(NORMAL+mat3(VIEW_MATRIX)*vec3(bump.x,0.,bump.y));
	ALBEDO=col;
	ROUGHNESS=.81;
	SPECULAR=.22;
}
