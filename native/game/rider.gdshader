shader_type spatial;
render_mode cull_disabled;
uniform sampler2D cloth : filter_linear_mipmap, repeat_enable;
varying vec3 local;
void vertex(){
	local=VERTEX;
}
void fragment(){
	vec3 base=COLOR.rgb;
	vec3 fold=texture(cloth,(local.xy+vec2(.66,.32)*local.z)*2.4).rgb;
	float fabric=smoothstep(.22,.35,local.y)*(1.-smoothstep(1.32,1.53,local.y));
	ALBEDO=base*(1.+fabric*(fold.b-.5)*.44);
	NORMAL=normalize(NORMAL+vec3(fold.rg-.5,0.)*.37*fabric);
	float lens=smoothstep(.62,.9,base.r)*(1.-smoothstep(.02,.09,base.b))*smoothstep(1.21,1.4,local.y);
	ALBEDO+=base*.09;
	ALBEDO=mix(ALBEDO,vec3(1.,.29,.018)*(.65+.35*NORMAL.y),lens);
	METALLIC=.4*lens;
	ROUGHNESS=mix(mix(.37,.73,fabric),.145,lens);
	SPECULAR=.36;
}
