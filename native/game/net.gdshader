shader_type spatial;
render_mode cull_disabled,depth_prepass_alpha;
uniform vec3 dye:source_color;
void fragment(){
	vec2 diamond=vec2(UV.x+UV.y,UV.x-UV.y)*7.5;
	float yarn=1.-smoothstep(.025,.078,min(abs(fract(diamond.x)-.5),abs(fract(diamond.y)-.5)));
	float tape=smoothstep(1.26,1.28,UV.y)+1.-smoothstep(.1,.15,UV.y);
	float fine=1.-smoothstep(.24,1.04,fwidth(diamond.x)+fwidth(diamond.y));
	ALBEDO=dye;
	ALPHA=clamp(tape+mix(.215,yarn*.95,fine),0.,1.);
	ROUGHNESS=.9;
}
