shader_type spatial;
render_mode blend_mix,unshaded,cull_disabled,depth_draw_never;
void vertex(){
	float diameter=length(MODEL_MATRIX[0].xyz);
	MODELVIEW_MATRIX=mat4(vec4(diameter,0.,0.,0.),vec4(0.,diameter,0.,0.),vec4(0.,0.,diameter,0.),VIEW_MATRIX*MODEL_MATRIX[3]);
}
void fragment(){
	vec2 radius=UV*2.-1.;
	ALBEDO=vec3(.91,.96,1.);
	ALPHA=.32*pow(max(1.-dot(radius,radius),0.),3.);
}
