shader_type spatial;
render_mode cull_disabled;
varying vec3 local;
varying vec3 axis;
void vertex(){
	local=VERTEX;
	axis=abs(NORMAL);
}
void fragment(){
	vec2 uv=vec2(mix(local.z,local.x,axis.z),local.y);
	vec2 cell=fract((uv+vec2(.3,.15))/vec2(1.7,3.2));
	float frame=step(min(cell.x,1.-cell.x),.032)+step(min(cell.y,1.-cell.y),.045);
	float variation=fract(sin(dot(floor(uv/vec2(1.7,3.2)),vec2(11.31,63.62)))*4625.7);
	vec3 color=mix(vec3(.026,.062,.082),vec3(.092,.166,.212),variation);
	color*=.7+.6*cell.y;
	color=mix(color,vec3(.21,.125,.072),step(.82,variation)*smoothstep(.1,.42,cell.y));
	ALBEDO=mix(color,vec3(.044,.044,.051),min(frame,1.));
	ROUGHNESS=mix(.26,.69,min(frame,1.));
	METALLIC=.22;
}
